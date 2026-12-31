// Local speech timing for the existing face decals. The knots are built
// only when somebody says a line. The playback cursor uses elapsed seconds,
// including frames that skip several sounds on a distant guest.
const enum Shape { Rest, Open, Wide, Round, Tuck, Teeth, Press }

function shapeOf(c: string) {
  if ('aáàâä'.includes(c)) return Shape.Open;
  if ('eiéíy'.includes(c)) return Shape.Wide;
  if ('oóuúüwq'.includes(c)) return Shape.Round;
  if ('fv'.includes(c)) return Shape.Tuck;
  if ('mbp'.includes(c)) return Shape.Press;
  return Shape.Teeth;
}
const ramp = (x: number) => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const bell = (t: number, k: number, from: number, span: number) =>
  ramp(1-Math.abs(t-k)/(t<k ? from : span));

export class Utterance {
  // 96 audible events cover the short venue lines. Longer lines grow
  // once, when the caller gives us their text, and reuse the storage.
  private ends = new Float32Array(96);
  private shapes = new Uint8Array(96);
  private marks = new Uint8Array(96);
  private total = 0;
  private n = 0;
  private i = 0;
  private elapsed = 0;
  private dur = 0;
  private question = false;
  private blinkIn: number;
  private blinkAge = 1;
  private lastYaw = 0;
  private listen = -1;
  private listenFor = 0;
  private side: number;
  private energy = 0;
  private drift = 0;
  shape = 0;
  blink = false;
  active = false;
  stroke = 0;
  release = 0;
  glance = 0;
  lift = 0;
  nod = 0;
  lean = 0;

  constructor(private random: ()=>number) {
    this.blinkIn = 2 + random()*3;
    this.side = random() < .5 ? -1 : 1;
    this.energy = .65+.35*random();
    this.drift = .23*random()-.11;
  }

  private event(shape: Shape, weight: number, mark = false) {
    this.total += weight;
    this.ends[this.n] = this.total;
    this.shapes[this.n] = shape;
    this.marks[this.n++] = +mark;
  }

  say(line: string, seconds: number) {
    this.listen = -1;
    this.n = this.i = this.total = this.elapsed = 0;
    this.shape = this.stroke = this.glance = this.lift = 0;
    this.dur = Math.max(0,seconds);
    this.question = line.includes('?');
    const words = line.toLowerCase().match(/[a-záéíóúüñ0-9']+|[,;:.!?]+/g);
    this.active = !!words && seconds > 0;
    if (!words || !this.active) return;
    const need = line.length*2+1;
    if (this.shapes.length<need) {
      this.ends = new Float32Array(need);
      this.shapes = new Uint8Array(need);
      this.marks = new Uint8Array(need);
    }
    let since = 3;
    for (let k=0;k<words.length;k++) {
      const word = words[k];
      if (',;:.!?'.includes(word[0])) {
        this.event(Shape.Rest,k+1===words.length ? .42 : 1.55);
        continue;
      }
      const stress = (word.length>=4 && since>1) ||
        (since>=3 && k+2>=words.length);
      since = stress ? 0 : since+1;
      let vowel=false,mark=stress;
      for(let j=0;j<word.length;j++) {
        const c=word[j];
        if(c==="'")continue;
        const shape=shapeOf(c);
        const sonant=shape<=Shape.Round;
        // Adjacent vowels mostly sustain one syllable. A final silent e
        // should not open the jaw again at the end of "drive".
        if(sonant && (vowel || (c==='e' && j===word.length-1 && j>2 && !word.endsWith('le'))))continue;
        if(sonant){this.event(shape,mark?1.47:1.15,mark);mark=false}
        else if(vowel || !j || shape!==Shape.Teeth) this.event(shape,shape===Shape.Press?.52:.38);
        vowel=sonant;
      }
      this.event(Shape.Rest,.18);
    }
    this.active = this.total>0;
  }

  // Called once when another guest takes the floor.
  hear(seconds: number) {
    if(this.active)return;
    this.listen = 0;
    this.listenFor = seconds;
    this.side = this.random()<.5 ? -1 : 1;
  }

  step(dt: number, yaw: number, level?: number) {
    this.blinkAge+=dt;
    this.blinkIn-=dt;
    const turn = Math.abs(yaw-this.lastYaw);
    if(turn>.18 && turn<Math.PI*2-.18 && this.blinkAge>2.3) this.blinkIn=Math.min(this.blinkIn,.04);
    this.lastYaw=yaw;
    if(this.blinkIn<=0) {
      this.blinkAge=0;
      this.blinkIn=2.25+this.random()*4.4;
    }
    this.blink=this.blinkAge<.115;
    let stroke=0,glance=0,lift=0,nod=0,lean=0;
    this.shape=Shape.Rest;
    if(!this.active && this.listen<0 && this.stroke+this.release+Math.abs(this.glance)+this.lift+this.nod+this.lean<1e-5)return;
    this.elapsed+=dt;
    if(this.elapsed+1e-6>=this.dur)this.active=false;
    if(this.active) {
      const u=this.elapsed/this.dur, where=u*this.total;
      while(this.i<this.n-1 && this.ends[this.i]<=where)this.i++;
      let shape=this.shapes[this.i];
      // A voice source can publish its current normalized envelope. The
      // route is optional. With caption-only dialogue the text owns it.
      if(level!==undefined) {
        if(level<.055)shape=Shape.Rest;
        else if(!shape)shape=level>.55 ? Shape.Open : Shape.Teeth;
      }
      this.shape=shape;
      // An accent spans the preparation and release around a vowel.
      for(let j=Math.max(0,this.i-5); j<Math.min(this.n,this.i+4); j++){
        if(!this.marks[j])continue;
        const center=((this.ends[j]+(this.ends[j-1]||0))*.5)/this.total*this.dur;
        stroke=Math.max(stroke,bell(this.elapsed,center,.24,.39));
      }
      glance=this.side*bell(u,.45+this.drift,.15,.22);
      lift=this.question?bell(u,.88,.23,.14):0;
    } else if(this.listen>=0){
      this.listen+=dt;
      const t=this.listen;
      nod=bell(t,.46+this.side*.11,.14,.24)+.65*bell(t,this.listenFor-.12,.15,.28);
      lean=ramp(t/.51)*ramp((this.listenFor+.39-t)/.6);
      glance=-this.side*bell(t,this.listenFor*.64,.25,.44);
      if(t>this.listenFor+.45)this.listen=-1;
    }
    const k=1-Math.exp(-dt/.085);
    this.release+=(this.stroke-this.release)*(1-Math.exp(-dt/.132));
    this.stroke+=(stroke*this.energy-this.stroke)*k;
    this.glance+=(glance-this.glance)*k;
    this.lift+=(lift-this.lift)*k;
    this.nod+=(nod*this.energy-this.nod)*k;
    this.lean+=(lean-this.lean)*k;
  }
}
