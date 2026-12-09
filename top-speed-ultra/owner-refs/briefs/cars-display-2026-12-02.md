# Brief: cars pass 2, the cars on display (2026-12-02)

The owner (2026-12-02 morning, `owner-refs/DECISIONS.md` "The cars after the night's passes"): "keep rdneidng the cars
on display to make them look better", "yes change it" (different headlights for the GT and the Folata), and, with
`images/hypercar-wheel-2026-12-02/wheel-preview-v10.webp`: "I just need carbon fiber at the bottom of the steering
wheel like the flat part, not the connecting part". v42 on the live link is the starting point (`claude/pursuit-one`
89134d4 and later). Cars pass 1's notes: `control/gfx/cars-pass1/README.md`.

## 1. The OC Hypercar's wheel: carbon on the flat bottom only
- Carbon twill on the rim's flat bottom section only (Retro and Ultra, as cars pass 1 made it).
- The bottom spoke joining the rim to the hub goes back to what it was before cars pass 1 (no carbon; drop the blue
  line the pass added down it); its white road-lines graphic stays.
- The rim's top stays as it is (carbon, the owner's wheel reference `images/hyper-wheel/wheel-ref-1.webp`), and the
  silver end caps stay.
- Proof: seat-view pairs on Retro Low and Ultra beside the owner's screenshot.

## 2. Headlights: the Rossini GT, the Folata and the Tempesta each their own face
- The three share one body; at garage size the GT and the Folata read as one car in two colours, and the Tempesta has
  the GT's twin lamps. Give the Folata, and the Tempesta, their own headlamp signature (shape of the lit element,
  its count and placement, the lamp's housing), so each car's face is recognisably its own from the garage stage's
  hero angle at phone size and from the front. The GT keeps its own.
- Our own designs: no real car's lamp shapes or light signatures. Names, ids, the round "R" badge stay.
- Night: the new lamps light as the old did (beams from the lamps, the cluster's own glow).

## 3. The Folata's wheels: gloss white stays (the owner left it to us, 2026-12-02)

## 4. Every car on the garage display, better
- Judge each of the six on the garage stage at the hero angle, at phone size (393 x 852, DPR 3, the real garage)
  and on the wide garage (1440 x 900): paint and its reflections, wheels and tyres, lamps, panel shading, the cabin
  seen through the glass, the turntable and the stage's light on the car. Rank what reads worst and fix from the top.
- The stage scene (`src/preview/reveal.ts`: its lights, its environment, its camera's framing) is yours for this,
  for the showroom; the Founder Edition's own reveal plays on the same stage, so keep it working and show it.
  Keep the stage's fog (0a507ce) and the strips' `fog: false`. `Game.drawStage` and the garage's CSS are not to be
  changed.

## Proof and limits
- Before/after pairs from the same camera for each change; each car's triangles and draw calls at phone and high
  quality before and after (budgets in `src/preview/spec.ts`); the geometry hashes of every car not meant to change.
- Checks on start and final builds: `tsc` on both configs; `--only=boot,render,scarlatta,store-founders,progression`;
  `--only=phone '--check=garage|Founder Edition card|steering wheel'`.
- Notes and pairs in `control/gfx/cars-pass2/`, a labelled `compare.jpg`; one entry in `PROJECT_OC_PROGRESS.md`.
