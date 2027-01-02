import * as THREE from 'three';

// Inked cover only. Bind-space dimensions are in millimetres, so marks
// follow Chad's skinned neck, facing and folded shirt when he leans.
export function clothInk(model:THREE.Group){
  const suit=model.getObjectByName('Tailoring');
  if(!(suit instanceof THREE.SkinnedMesh)||!(suit.material instanceof THREE.MeshStandardMaterial))return;
  const geo=suit.geometry, pieces:{part:string,start:number,end:number}[]=geo.userData.ranges;
  if(!pieces)return;
  const cut=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
  for(const {part,start,end} of pieces){
    // Ultra's rolled leaf and lapel use regular patch grids. Skip the
    // separate, thin return faces and interior lining when tracing hems.
    let rows=1,cols=1,id=0;
    const size=end-start;
    if(part==='neck')id=1;
    if(part==='shirt'&&size===8*15){id=2;cols=8;rows=15}
    if(part==='collar'&&size===35*5){id=9;cols=35;rows=5}
    if(part==='collar'&&size===9*11){id=3;cols=9;rows=11}
    if(part==='lapel'&&size===10*11){id=4;cols=10;rows=11}
    if(part==='jacket'||part.startsWith('sleeve'))id=5;
    if(part==='square'&&size===3)id=6;
    if(part==='placket')id=7;
    if(part==='lapel'&&size===7*6){id=8;cols=7;rows=6}
    if(!id)continue;
    for(let i=start;i<end;i++){
      const u=cols>1?((i-start)%cols)/(cols-1):0;
      const v=rows>1?Math.floor((i-start)/cols)/(rows-1):0;
      if(id===2){
        // The shirt edge curves more quickly at the final button. Measure
        // the distance to the actual edge on this row of the pattern.
        const row=i-(i-start)%cols;
        const d=geo.attributes.position.getX(i)-geo.attributes.position.getX(row);
        cut.setXYZ(i,id,Math.abs(d)*1000,v);
      }else cut.setXYZ(i,id,u,v);
    }
  }
  geo.setAttribute('tailorCut',cut);
  suit.material.onBeforeCompile=shader=>{
    const pass='varying vec3 vTailorCut, vClothPoint;\n';
    shader.vertexShader='attribute vec3 tailorCut;\n'+pass+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vTailorCut=tailorCut;
      vClothPoint=position*1000.;
    `);
    // Only the cover has a broad warm key. The gap between the chin
    // and clavicle gives its shadow a much wider edge than a shirt fold.
    // Keep the stock contact filter on the cloth and the sunset rim.
    const shadows=THREE.ShaderChunk.shadowmap_pars_fragment.replace(
      'if ( frustumTest ) {',neckShadow+'\nif ( frustumTest ) {');
    shader.fragmentShader=pass+strokes+shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>',shadows)
      .replace('#include <opaque_fragment>',`
      outgoingLight=clothLight(outgoingLight);
      #include <opaque_fragment>
    `);
  };
}

// Sample the shadow of the actual sculpt. A Vogel disk distributes
// taps without the bands of a regular grid. Reject shallow depth
// differences close to the receiver as the footprint widens.
const neckShadow=`
  if(frustumTest && shadowRadius>4.25 && abs(vTailorCut.x-1.)<.1){
    vec2 dir=vec2(1.,0.);
    float shade=0.;
    float width=mix(.006,.032,1.-smoothstep(1550.,1634.,vClothPoint.y));
    for(int j=0;j<64;j++){
      float radius=sqrt((float(j)+.5)/64.)*width;
      vec2 at=shadowCoord.xy+dir*radius;
      float gap=shadowCoord.z-unpackRGBAToDepth(texture2D(shadowMap,at));
      shade+=smoothstep(.0008+radius*.15,.003+radius*.46,gap);
      dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    }
    return 1.-shade/64.;
  }
`;
const strokes=`
float bell(float d,float width){
  d/=width;
  return exp(-d*d);
}
// Fold, its turned edge and the narrow shadow cast below it.
float crease(float d,float width){
  return .19*bell(d-width*1.1,width)-.43*bell(d,width)-.18*bell(d,.58);
}
// A few irregular tapered hairs, each curved in a separate patch of skin.
// Overlapping fields avoid the look of a combed, repeating stripe.
float fineHair(vec2 p,float scale){
  vec2 cell=vec2(p.x+.23*p.y,p.y)*scale;
  vec2 tile=floor(cell);
  vec2 uv=fract(cell);
  vec3 seed=fract(vec3(tile.xyx)*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
  float t=(uv.y-.5-(rnd.x-.5)*.24)/(.34+.48*rnd.z)+.5;
  float axis=.24+.51*rnd.y+.21*sin(3.2*t+5.4*rnd.z)+(.5-rnd.x)*(t-.5)*.39;
  float taper=max(0.,t*(1.-t)*4.);
  return taper*bell(uv.x-axis,.045)*(.49+.49*rnd.y);
}
vec3 clothLight(vec3 light){
  float x=vClothPoint.x,y=vClothPoint.y,r=abs(x);
  float u=vTailorCut.y,v=vTailorCut.z;
  int id=int(vTailorCut.x+.5);
  float side=sign(x);
  float twill=cos(2.71*(x+.71*y)+.42*sin(.11*x)+.56*sin(.067*y));
  if(id==1){
    // Paired neck tendons meet just above the collarbones.
    float ridge=r-11.-.322*(y-1542.);
    float clavicle=y-1541.-.26*r;
    float neck=bell(y-1584.-9.*side,36.);
    float chest=bell(y-1496.,41.);
    float throat=y-1598.+.38*r+.061*x;
    float arc=ridge+6.7-.0032*(y-1580.)*(y-1580.)+.15*side;
    float tone=1.+neck*(.25*bell(ridge,7.)-.27*bell(arc,6.)-.16*bell(arc,.43)*bell(y-1571.-7.*side,18.));
    tone-=.3*bell(ridge-9.+.003*(y-1580.)*(y-1580.),.37)*bell(y-1572.-6.*side,25.);
    tone+=bell(r-24.,14.)*(.2*bell(clavicle,5.)-.31*bell(clavicle-6.,3.)
                         -.22*bell(clavicle-7.+side,.43)-.27*bell(clavicle+4.+.018*(r-20.)*(r-20.),.52));
    tone+=bell(r,12.)*(.11*bell(throat-9.,7.)-.36*bell(throat,1.2));
    tone-=.36*bell(x,9.)*bell(y-1538.,11.)+.16*bell(r,6.)*chest;
    tone-=.34*bell(r-.32*(y-1445.),5.)*bell(y-1506.,69.);
    float mark=cos(1.93*x+side*1.48*y+1.4*sin(.13*y));
    tone-=.16*smoothstep(.65,1.,mark)*bell(ridge+8.,8.)*neck;
    float field=bell(y-1507.-.55*r,14.)*bell(x+1.,14.);
    if(field>.02){
      vec2 p=vec2(r,y-1494.+4.*side);
      tone-=field*(.1+.59*fineHair(p,.16)+.58*fineHair(p+vec2(13.,5.),.189)+.5*fineHair(p+vec2(-8.,-4.),.25));
    }
    return light*max(.13,tone)*vec3(1.,.924,.884);
  }
  if(id==2){
    // One turned seam and diagonal pull lines from the buttons. Taper
    // their intersections so the two fold shadows do not form black dots.
    float tone=.94-.35*bell(r-49.,15.)*bell(y-1506.,57.);
    // Keep narrow seams continuous where the cast shadow just grazes
    // the raised trim. An interrupted shadow would break up the ink.
    float seam=bell(u-15.,2.);
    light=mix(light,vec3(.81,.68,.70),.63*seam);
    tone-=.46*bell(u-15.,.82)+.24*bell(u,.84);
    tone-=.13*bell(u-12.9,.19)*smoothstep(.01,.4,v);
    tone+=.11*bell(u-10.,4.)+.024*twill;
    float elbow=y-1451.-.66*r-.001*r*r-5.*side;
    tone+=.72*crease(elbow,4.4)*bell(r-48.,19.);
    tone-=.38*bell(elbow+2.,.24)*bell(r-43.,11.);
    float d=y-1441.-1.44*r+.006*r*r+side*6.;
    float pull=y-1434.+(.63+.31*side)*r+.0035*r*r;
    float waist=y-1382.-.54*r+side*6.+.003*r*r;
    tone+=(.72+.18*side)*crease(d,3.6)*bell(r-39.,21.)*smoothstep(15.,22.,u);
    tone+=(.69-.31*side)*crease(pull,4.7)*bell(r-32.,24.);
    tone+=(.71+.24*side)*crease(waist,5.2)*bell(r-32.,22.);
    tone+=.53*crease(pull-13.-.18*r,1.8)*bell(r-32.,16.);
    tone+=.47*crease(waist+10.+.23*r,1.9)*bell(r-39.,11.);
    tone-=.22*bell(r,6.7)*(bell(y-1430.,6.)+bell(y-1385.,6.));
    return light*max(.29,tone)*vec3(1.,.91,.826);
  }
  if(id==9){
    // The white stand is visible under the curved leaf.
    float hem=min(u,1.-u)*476.;
    float tone=.84-.36*bell(hem,.9)-.24*bell(hem-2.,.5)-.43*bell(v-1.,.036);
    return light*tone*vec3(1.,.905,.826);
  }
  if(id==3){
    // Roll into the turned point. Fade stitching where the hems converge.
    float hem=min(u,1.-u);
    float open=smoothstep(.025,.29,v);
    float tone=.7+.36*bell(u-.44,.36)-.31*bell(hem,.049)+.03*twill;
    tone-=.15*bell(hem-.11,.011)*open;
    tone+=.77*crease((u-.18-.24*v)*31.,2.5)*bell(v-.68,.18);
    tone+=.57*crease((u-.79+.18*v)*31.,2.)*bell(v-.26,.22)*open;
    float fold=v-.64+.22*u-.065*u*u+.06*side;
    tone+=(.36+.19*side)*crease(fold*130.,3.6)*bell(u-.31,.26);
    float pull=(u-.11-.63*(1.-v)*(1.-v))*28.;
    tone+=.58*crease(pull,2.3)*bell(v-.57-.08*side,.17);
    tone-=.38*bell(1.-v,.01);
    tone-=.18*bell(u-.19-.09*v,.013)*bell(v-.73,.21);
    return light*max(.24,tone)*vec3(1.,.928,.867);
  }
  if(id==4||id==8){
    float hem=min(u,1.-u);
    float rim=bell(hem,.019);
    float satin=.67+.61*bell(u-.36-.19*v,.23)+.12*twill;
    satin-=.45*rim+.21*bell(hem-.052,.009);
    if(id==4)satin-=.41*bell(v-1.,.008);
    return light*max(.18,satin)+vec3(.006,.009,.018)*bell(u-.51,.33);
  }
  if(id==5){
    float tone=.93+.096*twill;
    tone+=crease(y-1428.-.7*(r-170.),7.)*bell(r-171.,34.);
    tone-=.39*bell(y-1455.-.31*(r-44.),14.)*bell(r-122.,69.);
    return light*tone;
  }
  if(id==6)return light*(1.12+.38*cos(.59*x-.27*y)+.13*twill);
  if(id==7){
    float h=y-(y>1410.?1433.:1388.);
    float rim=bell(length(vec2(x,h))-3.68,.68);
    return light*(.88-.49*rim-.65*bell(r-1.25,.57)*bell(h,.8));
  }
  return light;
}
`;
