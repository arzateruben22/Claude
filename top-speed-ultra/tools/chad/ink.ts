// Optional live reference lighting study. This module belongs only to the
// offline studio. It never enters a game bundle or changes the saved mesh.
import * as T from 'three';

export function inkStudy(renderer:T.WebGLRenderer,cover=false){
  // Only the explicit Ink control allocates a second colour and depth buffer.
  const frame=new T.WebGLRenderTarget(1,1,{
    type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  });
  const sheet=new T.Scene(),view=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const pixel=new T.Vector2(),clip=new T.Vector2();
  const ink=new T.ShaderMaterial({
    defines:cover?{ILLUSTRATION:1}:{},
    uniforms:{photo:{value:frame.texture},depths:{value:frame.depthTexture},pixel:{value:pixel},clip:{value:clip}},
    depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D photo,depths;
      uniform vec2 pixel,clip;
      float rangeAt(vec2 uv){
        float d=texture2D(depths,uv).r;
        return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
      }
      float lightAt(vec2 uv){
        return sqrt(max(0.,dot(texture2D(photo,uv).rgb,vec3(.26,.59,.15))));
      }
      float paper(vec2 xy){
        vec3 p=fract(xy.xyx*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main(){
        vec2 p=gl_FragCoord.xy;
        float grain=paper(p)-.5;
        float z=rangeAt(coord);
        vec3 rgb=texture2D(photo,coord).rgb;
        bool surface=z<clip.y*.94;
        vec3 dye=linearToOutputTexel(vec4(surface?toneMapping(rgb):rgb,1.)).rgb;
        vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
        // Curvature rather than raw depth gradient keeps flat sloping
        // surfaces like the lapels free of spurious contours.
        float bend=abs(2.*z-rangeAt(coord+dx)-rangeAt(coord-dx))
                  +abs(2.*z-rangeAt(coord+dy)-rangeAt(coord-dy));
        float contour=smoothstep(.0014,.011,bend/z);
        float edge=length(vec2(lightAt(coord+dx)-lightAt(coord-dx),
                               lightAt(coord+dy)-lightAt(coord-dy)));
        // Depth can jump between overlapping pieces of a continuous
        // garment. Do not outline the invisible joins behind the lapels.
        contour*=mix(.04,1.,smoothstep(.043,.16,edge));
        float key=smoothstep(.061,.33,edge);
        float l=dot(dye,vec3(.26,.59,.15));
        float hatch=cos(dot(p,vec2(1.35,1.03))+1.81*sin(.097*p.y)+grain*2.3);
        float crossline=cos(dot(p,vec2(1.1,-1.26))+1.02*sin(.082*p.x)+grain*1.78);
        float shade=(.154*smoothstep(.68,1.,hatch)+.10*smoothstep(.76,1.,crossline))
                    *(1.-smoothstep(.29,.74,l));
        vec3 line=vec3(.043,.026,.048);
        if(surface){
          dye=(dye-.36)*1.055+.37;
          dye+=vec3(.035,.012,.014)*smoothstep(.16,.7,l);
          #ifdef ILLUSTRATION
            // Ink follows the direction of the plane. Etch a second set
            // of strokes in shadows, letting the paper show in the light.
            float slope=(rangeAt(coord+dx*3.)-rangeAt(coord-dx*3.));
            float axis=mix(-1.,1.,step(.001,slope));
            float cut=dot(p,vec2(1.17,axis*.94))+2.3*sin(.033*p.y)+1.71*sin(.027*p.x)+grain*1.25;
            float hatchA=smoothstep(.68,1.,cos(cut));
            float hatchB=smoothstep(.76,1.,cos(dot(p,vec2(-.65*axis,1.2))+grain*1.25));
            float pressure=.76+.22*sin(.065*p.x+.077*p.y)+.17*sin(.106*p.y-.042*p.x);
            float shadeA=.41*pressure*hatchA*(1.-smoothstep(.26,.76,l));
            float shadeB=.27*hatchB*(1.-smoothstep(.19,.45,l));
            float density=max(shadeA,shadeB);
            vec2 ox=1.85*dx,oy=1.85*dy;
            float layer=length(vec2(lightAt(coord+ox)-lightAt(coord-ox),
                                    lightAt(coord+oy)-lightAt(coord-oy)));
            float etch=.79*smoothstep(.073,.234,layer)*(1.-smoothstep(.3,.69,l));
            float outline=smoothstep(.0017,.016,abs(4.*z-rangeAt(coord+ox)-rangeAt(coord-ox)
                                                      -rangeAt(coord+oy)-rangeAt(coord-oy))/z);
            outline*=smoothstep(.026,.135,layer);
            // Prevent bright specular transitions from reading as scars.
            float edgeDepth=1.-smoothstep(.34,.67,l);
            outline*=max(edgeDepth,.62);
            dye+=vec3(.012,.022,.052)*(1.-smoothstep(.12,.28,l));
            contour*=max(.09,edgeDepth);
            dye=mix(dye,line,max(max(.85*outline,etch),density));
          #else
            dye=mix(dye,line,max(.74*key*(1.-smoothstep(.42,.95,l)),shade));
          #endif
        }
        dye=mix(dye,line,.86*contour);
        #ifdef ILLUSTRATION
          gl_FragColor=vec4(dye+grain*(surface?.047:.026),1.);
        #else
          gl_FragColor=vec4(dye+grain*.043,1.);
        #endif
      }
    `
  });
  sheet.add(new T.Mesh(new T.PlaneGeometry(2,2),ink));
  return (scene:T.Scene,camera:T.PerspectiveCamera)=>{
    const {width,height}=renderer.domElement;
    frame.setSize(width,height);pixel.set(1/width,1/height);clip.set(camera.near,camera.far);
    renderer.setRenderTarget(frame);
    try{renderer.render(scene,camera)}finally{renderer.setRenderTarget(null)}
    const {triangles,calls}=renderer.info.render;
    renderer.render(sheet,view);
    return {triangles,calls:calls+renderer.info.render.calls};
  };
}
