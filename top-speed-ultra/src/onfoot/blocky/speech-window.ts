// Reuse the mouth art on each existing sheet. Bend only the patch around
// the lips. The displacement decays to zero before the edge of its cell.
// One uniform pair per person, shared by all levels. No additional atlas.
import * as THREE from 'three';

const sx = [1,.99,1.11,.75,1.02,.9,.96];
const sy = [1,1.08,.59,.95,.43,.65,.71];
export function speakScale(shape: number, out: THREE.Vector2) {
  out.set(1/sx[shape]-1,1/sy[shape]-1);
}
export class SpeechWindow {
  private box = {value:new THREE.Vector4()};
  private scale = {value:new THREE.Vector2()};
  private y: number;
  constructor(x: number,y: number,w: number,h: number) {
    this.y=y;
    this.box.value.set(x,y,1/w,1/h);
  }
  pose(shape: number, drop=0) {
    this.box.value.y=this.y-drop;
    speakScale(shape,this.scale.value);
  }
  bind(mat: THREE.Material) {
    const before=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.onBeforeCompile=(shader,renderer)=>{
      before.call(mat,shader,renderer);
      shader.uniforms.voiceBox=this.box;
      shader.uniforms.voiceScale=this.scale;
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>', /* glsl */`
#include <common>
uniform vec4 voiceBox;
uniform vec2 voiceScale;
vec2 voiceUv(vec2 uv) {
  vec2 delta = uv - voiceBox.xy;
  vec2 f = abs(delta)*voiceBox.zw;
  float atten = 1.0 - smoothstep(.33,1.0,max(f.x,f.y));
  return uv + (delta * atten)*voiceScale;
}`)
        .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('vMapUv','voiceUv(vMapUv)'))
        .replace('vec2 lu = vMapUv,','vec2 lu = voiceUv(vMapUv),');
    };
    mat.customProgramCacheKey=()=>key+'|speech';
  }
}
