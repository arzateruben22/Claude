# Aurora Shift

One `aurora_shift_set` grant unlocks the jacket, trousers and sneakers across all supported avatar fits. Share one sweep across the equipped pieces. The matching vehicle finish `aurora_wrap` is a separate entitlement. Use its mint, cyan and lilac palette without making either reward a prerequisite for the other.

## Garment authoring

Use the existing rig and a charcoal base fabric. Reserve the finish for a continuous shoulder yoke, sleeve stripes, trouser side panels and shoe heel inserts. Check those joins on every fit in idle, running, crouching, seated driving and social poses. Leave skin, hair, eyes and body shape untouched.

Supply this mask as **linear data** with sRGB decoding off. Vertex colors or a texture both work. A missing mask defaults to zero coverage.

| Channel | Value from 0 to 1 |
|---|---|
| R | Coverage. Zero preserves the source material exactly. One applies the finish. Soften seams with intermediate values. |
| G | Pearl color. Paint broad transitions from mint at 0 through cyan at 0.5 to lilac at 1. Preserve the same dye direction at seams. |
| B | Shared normalized height in the avatar's rest pose. Soles are 0 and the collar is 1. Bake once across the whole outfit so the sweep crosses the shoes, trousers and jacket in order. |

## Rendering

1. Put the contents of `aurora-shift.glsl` after precision declarations in a GLSL ES 3.00 fragment shader. For another engine, translate the function into its material graph or shader language. Supply linear RGB from the neutral material before lighting. Use the smoothed unit surface normal and surface-to-camera vector in the same coordinate space.
2. Call `ocAuroraShift(OCAuroraSurface(baseColor, roughness, metallic), mask.rgb, dot(N, V), mode, sweepPhase)`. Feed the returned base color, roughness and metallic into the existing physically based lighting pass. Preserve normal maps, depth, opacity, culling and animation. Keep all emission, outlines and extra lights off.
3. In JavaScript, import `createAuroraController` from `./aurora.mjs`. Instantiate once per displayed outfit per viewer. Feed the following fields to `controller.frame(input)` every frame. Bind its integer `mode` and float `sweepPhase` to the function above. The controller neither grants items nor authorizes equip actions.

| Field | Input |
|---|---|
| `scene` | Use `wardrobe` for a private fitting preview or `social` for ordinary social spaces. Other scenes use the neutral fallback. |
| `competitive` | Resolve from the game mode on the viewer's device. Only explicit false permits color. Force true for races, Pursuit, their countdowns and competitive spectating. |
| `quality` | Lowercase `low`, `hd` or `ultra`. LOW uses a static palette. Bake the still variant if the device lacks shader support. |
| `reducedMotion` | Use the local viewer's preferences. Any value other than false suppresses the angle shift and sweep. |
| `nowMs` | Finite monotonic milliseconds, such as the render clock. |
| `cue` | Optional one-frame event. Use `preview` in the wardrobe, `arrival` for a consenting social arrival or `equip` for a deliberate equip action. Omit between events. |

Mode 0 uses matte titanium on charcoal. Mode 1 keeps a fixed pearl gradient. Mode 2 adds a gentle grazing-angle shift. In mode 2 a valid cue runs one soft 1.2 second upward sweep. The 3 second cooldown prevents rapid retriggering. A phase of −1 disables the sweep. Call `controller.cancel()` on skip or dismissal and discard the controller when the outfit is removed.

The viewer's competitive material and silhouette rules always take priority. Substitute the same standard outfit and material used for other competitors wherever visibility affects play. Apply the ordinary occlusion rules. Keep physics, movement, collision, audio, reputation and reward calculations unchanged.

## Check locally

Run `node --test aurora.test.mjs` from this directory. An optional `python3 check-gles.py` test compiles the actual shader in a Linux Mesa EGL and OpenGL ES 3 software context and checks rendered pixels. It requires Python 3, libEGL and libGLESv2. Keep both test files out of client builds.

These checks cover the reference functions only. Mesh fitting, mask painting, lighting calibration, live game integration and performance checks on the target devices remain part of the game build.
