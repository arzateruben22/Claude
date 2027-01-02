import * as THREE from 'three';

// Additional print lighting for the illustrated cover only. Work in the
// sculpt's own coordinates, including the animated mouth and upper lip.
// None of these pen marks are projected from the camera or a photograph.
export function faceInk(model:THREE.Group){
  const head=model.getObjectByName('Portrait');
  if(!(head instanceof THREE.Mesh)||!(head.material instanceof THREE.MeshStandardMaterial))return;
  const geo=head.geometry;
  const region=new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count),1);
  for(const {start,end,part} of geo.userData.ranges){
    const id=part==='skin'||part==='upper lip'?1:part==='wave'?2:part==='pinna'?3:part==='eye'?4:0;
    if(id)for(let i=start;i<end;i++)region.setX(i,id);
  }
  geo.setAttribute('inkRegion',region);
  head.material.onBeforeCompile=shader=>{
    const pass='varying vec4 vSculpt;\n';
    shader.vertexShader='attribute float inkRegion;\n'+pass+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSculpt=vec4(position*1000.,inkRegion);
    `);
    shader.fragmentShader=pass+brush+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=printLight(outgoingLight,normal,diffuseColor.r,vMapUv);
      #include <opaque_fragment>
    `);
  };
}

const brush=`
float falloff(float d,float w){
  return exp(-d*d/(w*w));
}
vec3 printLight(vec3 light,vec3 n,float red,vec2 uv){
  int id=int(vSculpt.w+.5);
  float x=vSculpt.x,h=vSculpt.y,u=abs(x);
  float grazing=1.-smoothstep(.05,.36,abs(n.z));
  if(id==2){
    // Break up the satin reflection into highlights along the flow
    // of individual locks, leaving ink-black hollows between them.
    float lane=cos(1800.*uv.x+3.*sin(42.*uv.y));
    float shine=smoothstep(.008,.053,light.r)*(.77+.23*lane);
    float fibres=sin(2201.*uv.x+3.5*sin(37.*uv.y)+1.35*sin(468.*uv.x));
    light*=.62+1.19*shine+.31*smoothstep(.62,1.,fibres);
    light*=mix(vec3(1.),vec3(1.11,.98,.88),shine);
    return light*(1.-.88*grazing);
  }
  if(id==3){
    float outer=1.-smoothstep(.0,.42,abs(n.x));
    return light*(1.-.78*grazing)*(1.-.69*outer)*vec3(.98,.8,.72);
  }
  if(id==4){
    // Small reflection of the terrace key, clipped by the moving lids.
    vec2 p=(uv*vec2(2048.,1024.)-vec2(128.,50.))/3.78;
    float glint=falloff(length(p-vec2(-1.45,.38)),.64);
    float bounce=falloff(length(p)-3.75,.89)*(1.-smoothstep(-2.,.3,p.y));
    return light+glint*vec3(.59,.65,.73)+bounce*vec3(.015,.032,.049);
  }
  if(id!=1||vSculpt.z<0.)return light;
  float skin=smoothstep(.08,.44,red);
  // Warm half tone. Vary the spacing and direction of the strokes
  // across the orbit, the cheek and the underside of the jaw.
  float cheek=falloff(u-51.,13.)*falloff(h-74.-.67*(u-45.),16.);
  float orbit=falloff(u-32.,18.)*falloff(h-110.,9.);
  float under=1.-smoothstep(-1.,6.,h-3.-max(0.,u-18.)*.62);
  float cut=cos(4.09*u+2.76*h+.6*sin(.82*h)+1.2*sin(.27*u));
  float ray=cos(2.92*u-3.8*h+.51*sin(.3*u+.28*h));
  float hatch=smoothstep(.59,.96,cut)*(.74+.26*sin(.61*h+.42*x));
  float crosshatch=smoothstep(.44,1.,ray);
  float density=.34*cheek+.22*orbit+.55*under;
  float tone=1.-hatch*density-crosshatch*(.12*orbit+.27*under);
  tone-=.53*under+.21*grazing;
  // A broken contour on the turned plane of the bridge. The tip
  // catches the same raking amber light as the rim of the cheek.
  float bridge=x+9.7-.18*(h-91.)+.008*(h-91.)*(h-91.);
  tone-=falloff(bridge,.43)*(.51*falloff(h-89.,6.)+.36*falloff(h-103.,4.8));
  float ala=h-65.6-.29*(u-10.)+.067*(u-10.)*(u-10.);
  tone-=.68*falloff(ala,.65)*falloff(u-10.,5.4);
  float cupid=h-44.1-.023*x-.0015*x*x-.32*cos(x*.25);
  tone-=.53*falloff(cupid,.59)*falloff(u,25.);
  tone+=.27*falloff(cupid+5.,1.7)*falloff(x+3.,8.);
  float rim=falloff(x+13.,1.64)*falloff(h-74.,3.2)
            +falloff(h-74.4+.035*(x+7.)*(x+7.),.83)*falloff(x+8.,3.7)
            +.67*falloff(bridge-1.26,.84)*falloff(h-86.,6.);
  float edge=falloff(x+50.-.26*(h-66.),2.1)*falloff(h-68.,12.);
  float spark=falloff(x+49.+.31*(h-68.),1.3)*falloff(h-68.,8.)
             +.51*falloff(x+46.+.28*(h-68.),.68)*falloff(h-67.,6.)
             +.43*falloff(x+53.+.19*(h-63.),.73)*falloff(h-64.,4.);
  float arch=h-102.-.018*(u-30.)*(u-30.)-.106*(u-31.);
  tone-=.37*falloff(arch,.39)*falloff(u-32.,10.);
  tone-=.21*falloff(arch+2.,.28)*falloff(u-39.,7.);
  tone+=.19*falloff(arch-1.7,.8)*falloff(u-34.,11.);
  tone-=.46*falloff(h-66.5-.065*u*u,.57)*falloff(u,4.);
  tone-=.36*falloff(h-31.8-.019*u*u,.83)*falloff(u,8.3);
  light*=max(.1,tone)*mix(vec3(1.),vec3(.98,.87,.74),skin);
  light+=vec3(.46,.127,.019)*skin*(rim*.97+edge*.66+spark*.61);
  return light;
}
`;
