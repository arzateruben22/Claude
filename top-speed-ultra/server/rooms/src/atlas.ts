import type { RoadData } from '../../drive/roads';

// Keep widths, tapers, rejoin targets and attribution exactly as baked.
// The first xyz is absolute. Subsequent centimetre deltas fit signed 16 bits
// because bake-roads samples each path every few metres.
export function packAtlas(data:RoadData):ArrayBuffer {
  const {strips,...meta}=data;
  const layout=strips.map(s=>[s[0],s[1],s.length]);
  const header=new TextEncoder().encode(JSON.stringify({meta,layout}));
  const total=strips.reduce((n,s)=>n+12+2*(s.length-5),4+header.length);
  const out=new ArrayBuffer(total), view=new DataView(out);
  view.setUint32(0,header.length,true);
  new Uint8Array(out,4,header.length).set(header);
  let p=4+header.length;
  for (const s of strips) {
    for (let i=2;i<5;i++) {
      if (!Number.isSafeInteger(s[i]) || s[i]!== (s[i]|0)) throw Error('Invalid road anchor');
      view.setInt32(p,s[i],true); p+=4;
    }
    for (let i=5;i<s.length;i++) {
      const d=s[i]-s[i-3];
      if (!Number.isInteger(d) || d< -32768 || d>32767) throw Error('Road sample outside packed range');
      view.setInt16(p,d,true); p+=2;
    }
  }
  return out;
}

export function readAtlas(input:ArrayBuffer):RoadData {
  const view=new DataView(input), bytes=view.getUint32(0,true);
  const {meta,layout}:{meta:Omit<RoadData,'strips'>;layout:number[][]}=
    JSON.parse(new TextDecoder().decode(new Uint8Array(input,4,bytes)));
  let p=4+bytes;
  const strips=layout.map(([left,right,length])=>{
    if (!Number.isSafeInteger(length) || length<8 || length%3!==2 || p+12+2*(length-5)>input.byteLength)
      throw Error('Truncated road strip');
    const s=Array<number>(length);
    s[0]=left; s[1]=right;
    for (let i=2;i<5;i++) { s[i]=view.getInt32(p,true); p+=4; }
    for (let i=5;i<length;i++) { s[i]=s[i-3]+view.getInt16(p,true); p+=2; }
    return s;
  });
  if (p!==input.byteLength) throw Error('Unexpected road bytes');
  return {...meta,strips};
}
