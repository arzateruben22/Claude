# The Rovente's design brief (owner, 2026-12-01)

The owner: "give me a pdf of the rovente to give to chaatgpt to make different type of model for the front and back
as i dont want it lloking similar to the oc hyper car".

- `Rovente-design-brief.pdf`: five landscape pages for an image model: the ask (a new front and rear, what to keep,
  what to avoid, what works in the game), the Rovente today from six sides, the two ends to redesign, the OC
  Hypercar's front and rear with the signatures the Rovente shares today (blue LED blade headlights, the deep splitter
  with canards, the full-width tail bar over a mesh panel, the strake diffuser), and the owner's original reference
  sheet as mood only (not its emblem or its tall wing).
- Renders: `tools/preview-shoot.mjs src/preview/test-car.ts` in the preview's day light with no roads (`shoot.sh`),
  build 87ef062. `make_pdf.py <out.pdf>` rebuilds the PDF from the images in this folder.
- What comes back from the owner goes to `owner-refs/images/rovente-<date>/`.
