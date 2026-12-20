# Studio showcase

One page that shows every site we've built, in the Afterhours direction
(see the 21st.dev library: `design-notes/afterhours-design-guide`).

- `work.js`: the only place to edit the studio name, inquiry email and each project.
- `swirl.js`: the rainbow ribbons that follow the cursor (WebGL2, no libraries).
  Still under reduced motion, paused off screen, 30fps on touch, CSS glow without WebGL2.
- `build.sh`: makes `dist/` with copies of the live demos under `dist/work/`.
  Run `bash sites/studio/build.sh`, then open `dist/index.html` from a local server.

Before sharing outside: get each client's OK to be shown (Los Güeros, Shawarma Queen,
Lumevina; UPSCALE already OK'd), set the real studio name and email in `work.js`,
and keep `noindex` until going public. Lumevina has no live demo link yet.
