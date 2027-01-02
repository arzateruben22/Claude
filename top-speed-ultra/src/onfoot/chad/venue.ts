// On Low the venues have no sun map or ambient occlusion. Put the driver
// in the existing people shadow batch, after the crowd's own entries. A
// repeated render (photo, custom camera) must replace, never append, them.
import {Matrix4,Vector3,Vector4,type Material,type Group,type Mesh,type InstancedMesh} from 'three';

// In V&V the ground lights are added after every crowd shadow. Preserve
// the contact directly beneath each Oxford in that same light pass. Only
// the explicit preview installs this hook, before the material's first use.
// Feet, ground lights and shadow batch all share the venue's local frame.
type Contacts=[Vector4,Vector4];
export function chadLampContacts(material:Material):Contacts|undefined{
  const tier=(globalThis as typeof globalThis & {__realChad?:string}).__realChad;
  if(tier!=='ultra'&&tier!=='retro')return;
  const pair:Contacts=[new Vector4(0,0,0,0),new Vector4(0,0,0,0)];
  const compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    shader.uniforms.uChadSoles={value:pair};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`
      #include <common>
      varying vec2 vChadFloor;`).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vChadFloor = position.xz;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
      #include <common>
      varying vec2 vChadFloor;
      uniform vec4 uChadSoles[2];
      float chadOcclusion(vec4 sole) {
        vec2 offsetXZ = vChadFloor - sole.xy;
        if (dot(offsetXZ, offsetXZ) > 0.10) return 0.0;
        float weight = length(sole.zw);
        if (weight < 0.001) return 0.0;
        vec2 axis = sole.zw / weight;
        vec2 d = vec2(dot(offsetXZ, axis), dot(offsetXZ, vec2(-axis.y, axis.x)));
        d *= vec2(3.48, 6.84);
        return 0.62 * weight * (1.0 - smoothstep(0.03, 1.0, dot(d, d)));
      }`).replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a *= 1.0 - max(chadOcclusion(uChadSoles[0]), chadOcclusion(uChadSoles[1]));`);
  };
  material.customProgramCacheKey=()=>key+'|chad-soles';
  return pair;
}

const stamp=new Matrix4(),size=new Vector3(),sole=new Vector3();
export function groundChad(root:Group|undefined,batch:InstancedMesh|undefined,count:number,low:boolean,lamps?:Contacts){
  if(lamps){lamps[0].set(0,0,0,0);lamps[1].set(0,0,0,0)}
  if(!batch)return;
  const real=root?.userData.realChad;
  if(!real&&!batch.userData.chadPatches)return;
  const limit=batch.instanceMatrix.count;
  const lift=batch.name==='crowd-blobs' ? .035 : .02;
  let at=count;
  function patch(x:number,y:number,z:number,angle:number,w:number,d:number){
    if(at>=limit)return;
    stamp.makeRotationY(angle).scale(size.set(w,1,d)).setPosition(x,y+lift,z);
    batch!.setMatrixAt(at++,stamp);
  }
  if(low&&real&&root?.visible){
    const body=root.getObjectByName('Tailoring') as Mesh|undefined;
    if(body?.visible&&body.layers.isEnabled(0)){
      const floor=root.userData.floor??root.position.y;
      const yaw=root.rotation.y;
      // The ankles sit well behind the middle of the Oxford soles.
      // Centre the broad occlusion over the standing footprint. This
      // also leaves a visible edge on the far side in the night view.
      patch(root.position.x+.063*Math.sin(yaw),floor,
        root.position.z+.063*Math.cos(yaw),yaw,.82,.74);
      // A foot aloft cannot have a dark contact directly underneath it.
      // Sample the heel and toe from the actual ankle through toe-off.
      for(const name of ['footL','footR']){
        const foot=root.getObjectByName(name);
        if(!foot)continue;
        foot.updateWorldMatrix(true,false);
        const m=foot.matrixWorld,e=m.elements;
        sole.set(0,-.091,.063).applyMatrix4(m);
        const gap=sole.y-floor-.144*Math.abs(e[9]);
        if(gap>=.096||gap<-.06)continue;
        const s=1-Math.max(0,gap)/.096;
        // The shared decal sits just above the pavement. At a low
        // camera the projected toe consumes its front falloff. Carry
        // the stamp 24 mm toward that toe, keeping the heel covered.
        const x=sole.x+.024*e[8],z=sole.z+.024*e[10];
        patch(x,floor,z,Math.atan2(e[8],e[10]),.28*s,.55*s);
        if(lamps&&Math.abs(floor)<.10)lamps[name==='footL'?0:1].set(x,z,s*e[8],s*e[10]);
      }
    }
  }
  batch.userData.chadPatches=at-count;
  batch.count=at;batch.visible=at>0;
  if(at>count)batch.instanceMatrix.needsUpdate=true;
}

// Both venues add their local reflected light before the standard material
// writes its linear colour. Use that light as the source of a broad bounce.
// Keep the face and the neck on the same curve, including the hands.
const bounced=new WeakSet<Material>();
function bounce(mesh:Mesh|undefined,hair:boolean){
  if(!mesh||Array.isArray(mesh.material))return;
  const m=mesh.material;
  if(bounced.has(m))return;
  bounced.add(m);
  const prior=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
  m.onBeforeCompile=(shader,renderer)=>{
    prior(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      {
        // Incidence is attenuated at grazing angles where the venue
        // already supplies rim light. No fill means no new light.
        vec3 base = diffuseColor.rgb;
        float faceOn = max(0.0, dot(normal, normalize(vViewPosition)));
        float keySide = max(0.0, dot(normal, vec3(-.48,.51,.71)));
        float light = min(.15, totalEmissiveRadiance.r / max(base.r,.015));
        float shade = 1.0 - smoothstep(.13,.54,outgoingLight.r);
        float skin = smoothstep(.05,.28,base.r-base.b);
        outgoingLight += base * vec3(1.0,1.11,1.34) * skin * light
          * (.31 + .88*keySide) * shade * smoothstep(.0,.57,faceOn);
        ${hair?`
        // Fresnel alone outlines the head. A soft, directional reflection
        // between the crown and the ear separates the dark, swept groups.
        float dark = 1.0 - smoothstep(.022,.13,base.r);
        float satin = smoothstep(.34,.96,keySide);
        float fibre = min(1.,base.g*21.0);
        // The stroke island is left of the packed skin and above the eye.
        // Keep the secondary reflection off the brows, lashes and stubble.
        float wave = 0.;
        #ifdef USE_MAP
          wave = step(vMapUv.x,.104) * step(.40,vMapUv.y) * step(vMapUv.y,.77);
        #endif
        float sweep = wave * (.019 + .174 * satin) * (.34 + .89 * fibre);
        outgoingLight += vec3(.58,.72,1.) * light * dark * shade
          * ((.016+.115*satin) * (.29+.93*fibre) + sweep) * smoothstep(.04,.42,faceOn);
        `:''}
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>key+(hair?'|chad-satin':'|chad-bounce');
}

// The low preset's stepped palette crushes deep wool and turns the shirt
// white at sunset. Remap its vertex colours once per preset change, keeping
// skin, wristwatch, buttons and vivid outfit colours in their original range.
const original=new WeakMap<Mesh,Float32Array>();
export function dressForVenue(root:Group,low:boolean){
  if(!root.userData.realChad)return;
  const m=root.getObjectByName('Tailoring') as Mesh|undefined;
  if(!m)return;
  bounce(root.getObjectByName('Portrait') as Mesh|undefined,true);
  bounce(m,false);
  const attr=m.geometry.getAttribute('color'),prior=original.get(m);
  if(!low){
    if(prior){attr.array.set(prior);attr.needsUpdate=true;original.delete(m)}
    return;
  }
  if(prior)return;
  original.set(m,new Float32Array(attr.array));
  for(const {part,start,end} of m.geometry.userData.ranges){
    const lapel=part==='lapel';
    const wool=lapel||part==='jacket'||part.startsWith('sleeve')||part.startsWith('trouser');
    const cotton=part==='shirt'||part==='collar'||part.startsWith('cuff');
    if(!wool&&!cotton)continue;
    for(let i=start;i<end;i++){
      const r=attr.getX(i),g=attr.getY(i),b=attr.getZ(i);
      if(wool&&b>r&&b>=g&&b<.09){
        const k=lapel?1.78:1.34;
        attr.setXYZ(i,r*k,g*k*1.1,b*k*1.27);
      }else if(cotton&&Math.min(r,g,b)>.44)attr.setXYZ(i,r*.71,g*.73,b*.76);
    }
  }
  attr.needsUpdate=true;
}
