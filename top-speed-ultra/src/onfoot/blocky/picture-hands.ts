// The hands on the wheel taken out of the owner's picture (owner, 2026-12-28: "Hands should look like this", owner-refs/images/hands-target-2026-12-28/
// all-hands-target.png; then, of the first try that takes the hand out of the picture itself, "just make it look as close as possible";
// owner-refs/briefs/hands-from-the-picture-2026-12-28.md). Each driver's panel of that picture is their own wheel view, so the hand in it is cut out
// (tools/hands-picture/make.py), given the picture's outline and skin and a rounded depth held in front of our real rim, closed at the back and sides,
// and hung on the same two bones as the hand it replaces: the hand's (it rides the rim) and the forearm's (the wrist follows it to the elbow).
//
// It is the hand that HOLDS THE WHEEL, on the shared rim, on the High and Ultra looks. The sleeve, the cuff and the watch stay the game's own (arms.ts),
// moved to where the picture has them (PictureFit); the picture's skin ends a little way in under the cuff, so the seam is the cuff's own edge.
// Whatever takes a hand off the wheel (a gear change's reach, the watch, a wave, the splash mitt, getting out) is done by the hand with fingers
// that was there before: the two change places over a few frames in a pattern of screen dots, as the driver does through a clear canopy (dissolve.ts).
// The one exception is the push of an ability (owner, 2026-12-28: "Hands still need to be fixed"; the target is the owner's own picture of that hand,
// owner-refs/images/chatgpt-launch-2026-12-28/04-open-push.png): the open hand is cut out of that picture the same way (tools/hands-picture/open.py,
// OpenData) and takes the closed one's place in the same dots, so no hand with fingers is seen in a push at all.
// Only Chad and Luna have these (owner, 2026-12-28, ~4 PM PT: everyone else keeps the block style): picture-arms.ts builds their arms, arms.ts everyone else's.
// On Retro Low they are the same hands, drawn by that look's own material (render/style.ts): the picture's skin in its steps of colour, its two-tone light and its ink outline.
import * as THREE from 'three';
import { patch } from '../../preview/car-kit';
import FIT from './picture/fit.json';
import { PICTURE_DATA } from './picture/index';

/** where the game's own wrist, cuff and sleeve go so that they meet a picture's hand: per side (0 right, 1 left) the wrist in the wheel's frame (m),
 *  and how far up the forearm from it the shirt cuff shows from and to (the sleeve's edge), null on a bare arm */
export interface PictureFit {
  wrist: [number, number, number][]; cuff: ([number, number] | null)[]; wide?: ([number, number] | null)[];
  /** the elbow the picture's forearm was drawn toward (the arms' frame, m): the game's own elbow on another car, rim or driver's reach is not quite there, and the forearm's part is turned to it */
  elbow?: [number, number, number][];
  /** a bare arm: where the picture's skin runs out into the game's own forearm, m up from the wrist, from where to where; and how wide the picture's arm is at those two (m) */
  bare?: ([number, number] | null)[]; bareWide?: ([number, number] | null)[];
  /** each side's cuff that much further up the arm than the picture has it (m): a watch between the hand and the cuff is then clear of the cuff */ cuffUp?: number[];
  /** the watch's (or the band's) middle, m up the forearm */ watchUp?: number; /** the wrist's width there (m), where it is not the arm's own */ watchWide?: number;
  /** a bare arm: the middle of the picture's arm at those two places (the arms' frame, on the rim it was made for) */ bareMid?: number[][][];
  /** a bare arm: the picture's forearm's own tone where it runs out (linear r, g, b), which the game's skin takes */ skin?: number[];
  /** the skin the picture was made for (linear r, g, b): the driver before a character is chosen picks a tone, and the picture's skin goes with it */ tone?: number[]; /** the arm's cloth and its cuff, wider by this */ grow?: number;
  /** the picture has the driver's rings in it: the game's own are left off the hand that holds the wheel */ rings?: boolean;
}
/** where a side's picture hand goes in this car: the part that rides the rim (the picture's place on the shared rim to this rim's), and the part that follows the forearm (the same, turned about the wrist to the game's own elbow) */
export interface PicturePlace { hand: THREE.Matrix4; fore: THREE.Matrix4 }
/** a driver's mesh and texture (picture/<id>.ts): points packed to 16 bits in a box, normals to 8, the right hand's points and triangles first */
/** (`f`: where a bare arm's picture runs out, each point's share of the way, 0 none .. 255 gone: it thins there in screen dots over the game's own forearm) */
export interface PictureData { id: string; tex: string; size: number[]; verts: number[]; tris: number[]; lo: number[]; span: number[]; pos: string; nrm: string; uv: string; w: string; f?: string; idx: string; fit?: PictureFit; open?: OpenData }
/** a driver's open push hand (picture/<id>-open.ts): one closed mesh in the hand's own frame (wheel-hands.ts H: mm, the wrist at 0, x to the thumb, y out of the back, z up the arm), packed as above */
export interface OpenData { id: string; tex: string; size: number[]; verts: number; tris: number; lo: number[]; span: number[]; pos: string; nrm: string; uv: string; idx: string }

export const PICTURE_FIT = FIT as unknown as Partial<Record<string, PictureFit>>;
/** each driver's data, fetched when their arms are first built (its own part of the build, like the cars' art): picture/index.ts, which make.py writes */
const DATA: Partial<Record<string, () => Promise<{ default: PictureData }>>> = PICTURE_DATA;
/** (tools/hands-picture/shoot.mjs) a mesh and texture handed in before the game starts, in place of the built one: how a new cut is looked at without a build */
// (and `__pictureHands = false` leaves them out altogether: the hands as they were before, for a picture of the two side by side)
const handed = (id: string): PictureData | undefined => (globalThis as unknown as { __pictureHands?: Record<string, PictureData> }).__pictureHands?.[id];
/** the drivers who have picture hands */
export const pictured = (): string[] => Object.keys(PICTURE_DATA);
export const pictureData = (id: string) => DATA[id]!().then((m) => m.default);
export const hasPicture = (id: string | undefined): id is string => !!id && (globalThis as unknown as { __pictureHands?: unknown }).__pictureHands !== false && (!!DATA[id] || !!handed(id)) && !!(handed(id)?.fit ?? PICTURE_FIT[id]);
export const pictureFit = (id: string): PictureFit => handed(id)?.fit ?? PICTURE_FIT[id]!;

const bytes = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };

/** the dots of the screen a hand is drawn on while the two change places: `uPicture` x the right hand's share of the hand with fingers, y the left's */
const DOTS = 'float pictureAt( vec2 p ) { p = mod( floor( p ), 4.0 ); vec2 a = mod( p, 2.0 ), b = floor( p * 0.5 ); return ( 4.0 * mod( 2.0 * a.x + 3.0 * a.y, 4.0 ) + mod( 2.0 * b.x + 3.0 * b.y, 4.0 ) + 0.5 ) / 16.0; }';
/** the hands with fingers give way to the picture's: a skinned material whose left arm's bones are 3 to 5 (arms.ts) */
/** (owner, 2026-12-28: the hands were near black in the sunset view.) With the sun low the hands on the wheel are in the cabin's shade and keep three tenths of a sun that
 *  hardly faces them, while the dash and the wheel beside them are lit by the cabin's own bounce. This is that bounce for the skin: a share of the sun's light, off the cabin, on what
 *  the sun itself does not reach (in the cabin's shade, hands-sun.ts vSunVis, or turned from it: driving into a low sun the backs of both hands face the driver and had none of it), all of it with the sun low and half with it high (a shaded hand at noon keeps its shade); nothing where the sun reaches, next to nothing by night (the sun is then the moon),
 *  none under a bridge's deck. After withSunShade, whose names it reads */
export const DUSK_FILL = 0.5;
/** (`open`: the open push hand, raised to the windscreen with its back to the driver. The sun is ahead or overhead, so it has almost none of it at any hour, and stood darker and more
 *  orange than the hand still on the wheel in the same frame: it has the whole bounce by day too. By night the moon stands in for the sun and the cabin is dark: there it keeps
 *  seven tenths of what light it has, so it does not stand out of the dark) */
export function duskFill(m: THREE.Material, open = false) {
  patch(m, open ? 'pictureDuskOpen' : 'pictureDusk', (sh) => {
    // (the bounce is the cabin's: three quarters of the sun's colour gone out of it. With four tenths gone the hands were sunburnt at sunset, deep red-brown beside a grey dash)
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if NUM_DIR_LIGHTS > 0
{ vec3 dN = inverseTransformDirection( normal, viewMatrix ); float dLum = dot( directionalLights[ 0 ].color, vec3( 0.2126, 0.7152, 0.0722 ) ), dLow = ${open ? '1.0' : '1.0 - 0.5 * smoothstep( 0.2, 0.6, inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix ).y )'};
  reflectedLight.indirectDiffuse += mix( directionalLights[ 0 ].color, vec3( dLum ), 0.75 ) * ( ${(open ? DUSK_FILL * 1.25 : DUSK_FILL).toFixed(3)} * dLow * ( 1.0 - vSunVis * smoothstep( 0.0, 0.45, dot( normal, directionalLights[ 0 ].direction ) ) ) * uSunWorld * ( 0.7 + 0.3 * dN.y ) ) * BRDF_Lambert( material.diffuseColor );
  ${open ? 'float dNight = 0.7 + 0.3 * smoothstep( 0.3, 0.8, dLum ); reflectedLight.directDiffuse *= dNight; reflectedLight.indirectDiffuse *= dNight;' : ''} }
#endif`);
  });
}
/** (`open`: an open push hand's own material, which is drawn on `openShare` of the dots: the ones the closed left hand has given away) */
export function givesWay(m: THREE.Material, share: { value: THREE.Vector2 }, own: boolean, openShare: { value: number } = { value: 0 }, open = false) {
  patch(m, own ? 'pictureOwn' : 'pictureOther', (sh) => {
    sh.uniforms.uPicture = share; if (own) { sh.uniforms.uPicOpen = openShare; sh.uniforms.uPicIsOpen = { value: open ? 1 : 0 }; }
    // (the arm's own skin, `aPicArm` 1, is nobody's hand: it never gives way. Beside a bare arm's picture the forearm has less: 0 inside the picture's arm, where it gives
    // way as the hand does, then more and more of the screen's dots, the ones the picture's far end leaves (`pictureFade`), so the two change places with no edge)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying float vPicSide;${own ? '' : '\nattribute float aPicArm;\nvarying float vPicArm;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvPicSide = skinIndex.x > 2.5 ? 1.0 : 0.0;${own ? '' : ' vPicArm = aPicArm;'}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vPicSide;${own ? '\nuniform float uPicOpen;\nuniform float uPicIsOpen;' : '\nvarying float vPicArm;'}\nuniform vec2 uPicture;\n${DOTS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{ float pk = vPicSide > 0.5 ? uPicture.y : uPicture.x; if ( ${own ? 'uPicIsOpen > 0.5 ? pictureAt( gl_FragCoord.xy ) >= uPicOpen : ( pk > 0.0 && pictureAt( gl_FragCoord.xy ) < pk )' : 'pk < 1.0 && vPicArm < 1.0 && ( vPicArm <= 0.0 ? pictureAt( gl_FragCoord.xy ) >= pk : pictureAt( gl_FragCoord.xy + 2.0 ) >= mix( vPicArm, 1.0, pk ) )'} ) discard; }`);
  });
}

export interface PictureHands {
  mesh: THREE.SkinnedMesh;
  /** true once the mesh and its texture are there to be drawn */
  ready(): boolean;
  /** which hands it draws (a side whose hand with fingers has all of it is left out) */
  show(right: boolean, left: boolean): void;
  /** the skin's tone now against the one the picture was made for (the driver before a character is chosen) */
  tint(hex: number, made?: number[]): void;
  tris: number; bytes: number;
  /** the open push hand, for a driver who has one: unseen and empty until its data has come (`on`: it is in the frame) */
  open: { mesh: THREE.SkinnedMesh; ready(): boolean; show(on: boolean): void } | null;
  dispose(): void;
}

/** the mesh for a driver's picture hands, on the arms' skeleton (bones 0-2 right, 3-5 left: upper, fore, hand; bound at the wheel straight). It is
 *  made empty and unseen, so the car's own passes over the arms' materials take it in, and is filled when its data and texture have come */
/** (`openAt`: an open hand's point and its normal, from the hand's own frame to the arms' bind pose, in place; it gives the forearm's share of the point, the hand's bone has the rest.
 *  `openShare`: how many of the screen's dots the open hand has, of the ones the closed left hand gives away) */
export function pictureHands(id: string, skeleton: THREE.Skeleton, share: { value: THREE.Vector2 }, tone: number, place: PicturePlace[], onReady: () => void, openShare: { value: number } = { value: 0 }, openAt?: (p: THREE.Vector3, n: THREE.Vector3) => number): PictureHands {
  const blank = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(12), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(12), 4)); g.setAttribute('aPicFade', new THREE.BufferAttribute(new Uint8Array(3), 1, true)); g.setDrawRange(0, 0); return g; };
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(12), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(12), 4)); geo.setAttribute('aPicFade', new THREE.BufferAttribute(new Uint8Array(3), 1, true));
  // (white under the picture's own colours; what the cabin's shade and night light read as this skin's tone is the driver's)
  // (its program is made with the others', behind the loading screen: so it has a picture from the start, one pixel of the driver's tone, and is in the scene
  // from the start with nothing to draw. The real picture then takes that one's place and no program is made on a driven frame)
  const skinOf = (open: boolean) => {
  const c0 = new THREE.Color(tone).convertLinearToSRGB(), first = new THREE.DataTexture(new Uint8Array([c0.r * 255, c0.g * 255, c0.b * 255, 255]), 1, 1); first.colorSpace = THREE.SRGBColorSpace; first.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.64, envMapIntensity: 0.6, map: first });
  mat.userData.bareSkin = true; mat.userData.albedo = new THREE.Color(tone); mat.userData.picture = true; mat.userData.fillWrap = true; mat.userData.retroKeepMap = true;   // (retroKeepMap, style.ts: on Retro Low the picture stays, in that look's steps of colour, and is not one flat tone)
    // (fillWrap: cabin-light.ts, the display's light at night)
  givesWay(mat, share, true, openShare, open);
  // (a bare arm's far end: fewer and fewer of the screen's dots, over the game's own forearm, which is the same tone there)
  patch(mat, 'pictureFade', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPicFade;\nvarying float vPicFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPicFade = aPicFade;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPicFade;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( vPicFade > 0.0 && pictureAt( gl_FragCoord.xy + 2.0 ) < vPicFade ) discard;');
  });
  // (a panel of the picture is 557 px wide and a hand in it 130: close up, on a desktop, its skin is softer than a pixel. A fine grain the size of a pore, a few
  // parts in a hundred, gone again where a pixel is larger than it is)
  const grain = { value: new THREE.Vector2(1, 1) };
  patch(mat, 'pictureGrain', (sh) => {
    sh.uniforms.uPicGrain = grain;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uPicGrain;\nfloat picHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }\nfloat picNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( picHash( i ), picHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( picHash( i + vec2( 0.0, 1.0 ) ), picHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#if defined( USE_MAP ) && defined( STANDARD )\n{ vec2 pq = vMapUv * uPicGrain; float pw = max( fwidth( pq.x ), fwidth( pq.y ) ), pg = ( picNoise( pq ) - 0.5 ) * ( 1.0 - smoothstep( 0.35, 0.9, pw ) ) + 0.6 * ( picNoise( pq * 0.37 + 9.1 ) - 0.5 ) * ( 1.0 - smoothstep( 0.9, 2.4, pw ) ); diffuseColor.rgb *= 1.0 + 0.085 * pg; }\n#endif');
  });
  return { mat, first, grain }; };
  const { mat, first, grain } = skinOf(false);
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.name = 'skin-picture'; geo.setDrawRange(0, 0); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = false;
  mesh.bind(skeleton, new THREE.Matrix4()); mesh.userData.place = place;   // (where it was put, for the checks: tests/picture-hands.mjs)
  // (the open push hand: its own mesh and picture, the same program; in the scene from the start with nothing to draw, like the one above)
  const O = openAt ? skinOf(true) : null, openGeo = O ? blank() : null, openMesh = O ? new THREE.SkinnedMesh(openGeo!, O.mat) : null; let openOk = false, openTex: THREE.Texture | null = null, openN = 0;
  if (openMesh) { openMesh.name = 'skin-picture-open'; openMesh.frustumCulled = false; openMesh.castShadow = true; openMesh.receiveShadow = false; openMesh.bind(skeleton, new THREE.Matrix4()); }
  let ok = false, gone = false, split = 0, all = 0, tex: THREE.Texture | null = null; const out: PictureHands = {
    mesh, ready: () => ok, tris: 0, bytes: 0,
    open: openMesh ? { mesh: openMesh, ready: () => openOk, show(on) { if (openOk) openGeo!.setDrawRange(0, on ? openN : 0); } } : null,
    show(right, left) { if (!ok) return; if (right && left) geo.setDrawRange(0, all); else if (right) geo.setDrawRange(0, split); else if (left) geo.setDrawRange(split, all - split); else geo.setDrawRange(0, 0); },
    tint(hex, made) { if (!made) return; const c = new THREE.Color(hex), q = (a: number, b: number) => Math.min(1.8, Math.max(0.15, a / Math.max(b, 1e-3))); mat.color.setRGB(q(c.r, made[0]), q(c.g, made[1]), q(c.b, made[2])); (mat.userData.albedo as THREE.Color).set(hex); },
    dispose() { gone = true; geo.dispose(); mat.dispose(); tex?.dispose(); first.dispose(); mesh.removeFromParent(); openGeo?.dispose(); O?.mat.dispose(); O?.first.dispose(); openTex?.dispose(); openMesh?.removeFromParent(); },
  };
  // (the Retro style gives a mesh a material of its own, made from ours when the arms were built, with the one pixel that stood in for the picture: that one takes the picture too)
  const worn = (m: THREE.SkinnedMesh, t: THREE.Texture) => { const w = m.material as THREE.MeshStandardMaterial; if (w && w.map && w.map !== t) w.map = t; };
  const fill = (d: PictureData, img: HTMLImageElement | ImageBitmap) => {
    if (gone) return;
    const n = d.verts[0] + d.verts[1], P = new Uint16Array(bytes(d.pos).buffer), N = new Int8Array(bytes(d.nrm).buffer), U = new Uint16Array(bytes(d.uv).buffer), W = bytes(d.w), I = bytes(d.idx);
    const pos = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const nrm = new Float32Array(n * 3), p = new THREE.Vector3(), q = new THREE.Vector3(), rot = place.map((s) => [new THREE.Matrix3().setFromMatrix4(s.hand), new THREE.Matrix3().setFromMatrix4(s.fore)]);
    for (let v = 0; v < n; v++) {
      // (each point in its place in this car: the hand's part with the rim, the forearm's part turned to the elbow, the wrist between the two)
      const side = v < d.verts[0] ? 0 : 1, b = side * 3, w = W[v] / 255, S = place[side], R = rot[side];
      p.set(d.lo[0] + (P[v * 3] / 65535) * d.span[0], d.lo[1] + (P[v * 3 + 1] / 65535) * d.span[1], d.lo[2] + (P[v * 3 + 2] / 65535) * d.span[2]); q.copy(p).applyMatrix4(S.fore); p.applyMatrix4(S.hand).lerp(q, w); p.toArray(pos, v * 3);
      p.set(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); q.copy(p).applyMatrix3(R[1]); p.applyMatrix3(R[0]).lerp(q, w).normalize().toArray(nrm, v * 3);
      si[v * 4] = b + 2; si[v * 4 + 1] = b + 1; sw[v * 4] = 1 - w; sw[v * 4 + 1] = w;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2, true));
    geo.setAttribute('aPicFade', new THREE.BufferAttribute(d.f ? bytes(d.f) : new Uint8Array(n), 1, true));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(I.buffer) : new Uint16Array(I.buffer), 1));
    split = d.tris[0] * 3; all = split + d.tris[1] * 3;
    tex = new THREE.Texture(img as HTMLImageElement); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.needsUpdate = true;
    mat.map = tex; worn(mesh, tex); first.dispose(); grain.value.set(d.size[0] * 1.6, d.size[1] * 1.6);   // (a grain to 0.6 of the texture's own px: about a third of a millimetre on the hand)
    out.tris = d.tris[0] + d.tris[1]; out.bytes = Math.round(d.size[0] * d.size[1] * 4 * 4 / 3);
    ok = true; onReady();
  };
  const picOf = (img: HTMLImageElement) => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  const fillOpen = (d: OpenData, img: HTMLImageElement) => {
    if (gone || !O || !openAt) return;
    const n = d.verts, P = new Uint16Array(bytes(d.pos).buffer), N = new Int8Array(bytes(d.nrm).buffer), U = new Uint16Array(bytes(d.uv).buffer), I = new Uint16Array(bytes(d.idx).buffer), ix = Uint16Array.from(I);
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let v = 0; v < n; v++) {
      p.set(d.lo[0] + (P[v * 3] / 65535) * d.span[0], d.lo[1] + (P[v * 3 + 1] / 65535) * d.span[1], d.lo[2] + (P[v * 3 + 2] / 65535) * d.span[2]); q.set(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]).normalize();
      const w = openAt(p, q); p.toArray(pos, v * 3); q.toArray(nrm, v * 3); si[v * 4] = 5; si[v * 4 + 1] = 4; sw[v * 4] = 1 - w; sw[v * 4 + 1] = w;   // (the left arm's hand and forearm bones)
    }
    // (the left hand is the made one's mirror image: where that has turned a triangle to face inward, it is turned back)
    { const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3(); let inward = 0;
      for (let t = 0; t < ix.length; t += 3) { a.fromArray(pos, ix[t] * 3); b.fromArray(pos, ix[t + 1] * 3).sub(a); c.fromArray(pos, ix[t + 2] * 3).sub(a); m.fromArray(nrm, ix[t] * 3).add(q.fromArray(nrm, ix[t + 1] * 3)).add(q.fromArray(nrm, ix[t + 2] * 3)); if (b.cross(c).dot(m) < 0) inward++; }
      if (inward > ix.length / 6) for (let t = 0; t < ix.length; t += 3) { const k = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = k; } }
    const g = openGeo!; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); g.setAttribute('aPicFade', new THREE.BufferAttribute(new Uint8Array(n), 1, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
    openTex = picOf(img); O.mat.map = openTex; worn(openMesh!, openTex); O.first.dispose(); O.grain.value.set(d.size[0] * 1.6, d.size[1] * 1.6); openN = ix.length; openOk = true; onReady();
  };
  const load = async () => {
    const d = handed(id) ?? (await DATA[id]!()).default, img = new Image(); img.src = d.tex; await img.decode(); fill(d, img);
    if (d.open && O) { const im = new Image(); im.src = d.open.tex; await im.decode(); fillOpen(d.open, im); }
  };
  load().catch(() => { /* (no picture: the hands with fingers stay) */ });
  return out;
}
