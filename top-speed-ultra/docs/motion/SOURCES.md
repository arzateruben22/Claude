# Human movement sources

All animation changes here are original equations on the project's existing skeleton. No recorded performance, lifted keyframe, third-party motion file, recognizable dance or commercial asset is included. No claim is made about a motion database's redistribution terms. We used no recording.

The following references informed the design. No article text, figures or numerical tables are bundled. Copyright remains with the respective authors and publishers. The annotations specify which principles are used. The angles, thresholds and coefficients in code are game-specific settings.

* Hof AL, “Scaling gait data to body size,” Gait & Posture 4 (1996), 222–223. Walking time scales with the square root of leg length for dynamically similar strides. The animator already includes this factor. The cast's shorter block legs also require a reach cap.
* Bruijn SM, Meijer OG, van Dieën JH, Kingma I, Lamoth CJC, “Coordination of leg swing, thorax rotations, and pelvis rotations during gait,” Gait & Posture 27 (2008), 455–462. Opposing transverse rotations distribute the action of a stride between pelvis and upper trunk. Our small angular offsets are constrained by the existing rigid waist.
* Collins SH, Adamczyk PG and Kuo AD, “Dynamic arm swinging in human walking,” Proceedings of the Royal Society B 276 (2009), 3679–3688, [DOI](https://doi.org/10.1098/rspb.2009.0664). Counter-swing and passive follow-through informed the elbow and wrist timing.
* Novacheck TF, “The biomechanics of running,” Gait & Posture 7 (1998), 77–95, [DOI](https://doi.org/10.1016/S0966-6362(97)00038-6). Distinguishing stance, float and recovery. A drawn block shoe cannot flex, so clearance must be measured at its actual edges.

The review tools use the project's installed Three.js, esbuild, Vite and Playwright, plus local FFmpeg and ffprobe for capture. They add no game dependencies. References to the original studio and game source paths in LOG.md identify the comparison revision.

Two private owner-supplied phone recordings, 8.11 and 9.23 seconds long, informed the 1 January 2027 running review. I observed the silhouette and estimated cycle duration in straight sections. The reference is credited here for style and pace only. The movement is original math for OC Ultra's rig. No source footage, sound, art, interface, game data or pose sequence from those examples is redistributed.
