// Reuse the mouth art on each existing sheet. Bend only the patch around
// the lips. The displacement decays to zero before the edge of its cell.
// One uniform pair per person, shared by all levels. No additional atlas.
import * as THREE from 'three';

const sx = [1,.99,1.11,.75,1.02,.9,.96];
const sy = [1,1.08,.59,.95,.43,.65,.71];
export function speakScale(shape: number, out: THREE.Vector2) {
  out.set(sx[shape]-1,sy[shape]-1);
}
// Jordy's procedurally drawn mouth occupies just 16% of his face.
// Use a larger range inside the same fixed window of his decal.
const compactX = [1,1.19,1.56,.52,.84,1.14,.65];
const compactY = [1,1.67,.66,1.12,.22,.40,.37];
export class SpeechWindow {
  private box = {value:new THREE.Vector4()};
  private scale = {value:new THREE.Vector2()};
  private eyes = {value:new THREE.Vector4()};
  private lids = {value:0};
  private y: number;
  constructor(x: number,y: number,w: number,h: number,private compact = false) {
    this.y=y;
    this.box.value.set(x,y,1/w,1/h);
  }
  pose(shape: number, drop=0) {
    this.box.value.y=this.y-drop;
    if (this.compact) this.scale.value.set(compactX[shape]-1,compactY[shape]-1);
    else speakScale(shape,this.scale.value);
  }
  look(glance: number, lift: number, y: number, h: number, lids=0) {
    this.lids.value=lids;
    this.eyes.value.set(glance,lift,y,h);
  }
  bind(mat: THREE.Material) {
    const before=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.onBeforeCompile=(shader,renderer)=>{
      before.call(mat,shader,renderer);
      shader.uniforms.voiceBox=this.box;
      shader.uniforms.voiceScale=this.scale;
      shader.uniforms.voiceEyes=this.eyes;
      shader.uniforms.voiceLids=this.lids;
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>', /* glsl */`
#include <common>
uniform vec4 voiceBox;
uniform vec2 voiceScale;
uniform vec4 voiceEyes;
uniform float voiceLids;
vec2 voiceUv(vec2 uv) {
  vec2 delta = uv - voiceBox.xy;
  vec2 f = abs(delta)*voiceBox.zw;
  // A rational taper preserves the order of the texels even on the
  // narrowest mouth. Keep the temple, nose and chin fixed.
  float atten = 1.0 - min(1.,max(f.x,f.y));
  vec2 result = voiceBox.xy + delta / (1.0+atten*voiceScale);
  if (voiceEyes.w > 0.0) {
    float row = (uv.y-voiceEyes.z)/voiceEyes.w;
    float pupil = 1.0-smoothstep(.035,.11,abs(row));
    float brow = 1.0-smoothstep(.035,.118,abs(row-.158));
    result.x -= .035*voiceEyes.x*pupil/voiceBox.z;
    result.y -= .019*voiceEyes.y*brow*voiceEyes.w;
  }
  return result;
}
// During a spoken blink take only the upper face from the blink row.
// Use derivatives before the row jump to avoid a blurred horizontal seam.
vec4 voiceMap(sampler2D tex, vec2 uv) {
  vec2 at = voiceUv(uv);
  float lids = voiceLids * step((voiceEyes.z+voiceBox.y)*.5, uv.y);
  return textureGrad(tex,at+vec2(0.,lids),dFdx(at),dFdy(at));
}`)
        .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D','voiceMap'))
        .replace('vec2 lu = vMapUv,','vec2 lu = voiceUv(vMapUv),');
    };
    mat.customProgramCacheKey=()=>key+'|speech';
  }
}
