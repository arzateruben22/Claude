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
    if(part==='shirt'&&size===8*15)id=2;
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
      cut.setXYZ(i,id,u,v);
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
    shader.fragmentShader=pass+strokes+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=clothLight(outgoingLight);
      #include <opaque_fragment>
    `);
  };
}

const strokes=`
float bell(float d,float width){
  d/=width;
  return exp(-d*d);
}
// Fold, its turned edge and the narrow shadow cast below it.
float crease(float d,float width){
  return .19*bell(d-width*1.1,width)-.43*bell(d,width)-.18*bell(d,.58);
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
    float neck=bell(y-1584.,45.);
    float chest=bell(y-1496.,41.);
    float tone=1.+neck*(.14*bell(ridge,9.)-.17*bell(ridge+9.,5.)-.085*bell(ridge+9.,1.));
    tone+=bell(r-21.,15.)*(.12*bell(clavicle,6.)-.24*bell(clavicle-6.,3.));
    tone-=.26*bell(x,10.)*bell(y-1538.,10.)+.15*bell(r,6.)*chest;
    tone-=.37*bell(r-.32*(y-1445.),5.)*bell(y-1506.,69.);
    float mark=cos(1.93*x+side*1.48*y+1.4*sin(.13*y));
    tone-=.2*smoothstep(.68,1.,mark)*bell(ridge+8.,8.)*neck;
    return light*tone*vec3(1.,.934,.91);
  }
  if(id==2){
    // Placket inside the open V, compression below the collar, and
    // diagonal pull lines towards the first fastened button.
    float inset=r-max(0.,(y-1446.)*.315);
    float tone=.91-.38*bell(r-49.,15.)*bell(y-1506.,57.);
    tone-=.33*bell(inset-14.5,.9)+.29*bell(inset,.86);
    tone+=.19*bell(inset-10.,4.)+.04*twill;
    tone+=.73*crease(y-1430.-1.36*r+.005*r*r+side*4.,3.3)*bell(r-24.,17.);
    tone+=(.53+.18*side)*crease(y-1428.+(.66+.22*side)*r-.002*r*r,4.)*bell(r-37.,20.);
    tone+=(.46-.33*side)*crease(y-1386.-.38*r+side*6.,4.7)*bell(r-22.,16.);
    tone-=.29*bell(r,6.7)*(bell(y-1430.,6.)+bell(y-1385.,6.));
    return light*max(.18,tone)*vec3(1.,.92,.84);
  }
  if(id==3){
    // Broad roll into a sharp back-turned point. Use the actual pattern
    // coordinates, avoiding lines across the seam where the collar turns.
    float hem=min(u,1.-u);
    float tone=.71+.32*bell(u-.44,.36)-.37*bell(hem,.053)+.035*twill;
    tone-=.12*bell(hem-.093,.016);
    tone+=crease((u-.22-.19*v)*31.,2.5)*bell(v-.68,.18);
    tone+=crease((u-.79+.18*v)*31.,2.)*bell(v-.26,.22);
    return light*mix(tone,.96,smoothstep(.61,.91,v))*vec3(1.,.95,.89);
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
