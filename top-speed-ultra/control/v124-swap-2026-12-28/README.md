# The swap between the two scenes, a picture every 1/30 s (Dec 28 2026)

Ultra, 390 x 844. `new` is 46365190f, `earlier` is 4f2a90691. `lot57` is Diamond Boulevard, `stoppage` is Vega & Vinnie's.

- `<new|earlier>-<car>-<place>-<day|night>.jpg`: above getting out, below getting in; two pictures before the swap, seven after.
- `numbers.txt`: brightness (0 to 255) of a spot on the car, followed as the view turns; 0 is the first picture after the swap.
- `halo-sill.jpg`: the Halo's door sill by day at Vega & Vinnie's, above new, below earlier.
- `hypercar-see-through-new.jpg`: the drive and the walk by day, each as the screen shows it and as a copy of the canvas,
  then the picture's alpha (grey is see-through). `...-live-and-vegas.jpg`: the live version, then the new one at Vega & Vinnie's.
- `hypercar-first-picture.jpg`: out, then in: the last picture before the swap and the two after it.
- The scripts run from `tests/`. The pictures in the strips are copies of the canvas: by day on the walk they do not show the
  page behind the Hypercar's paint, the screen does.
- `swap-screenshots.mjs`: as `swap-film.mjs`, with a real screenshot of every picture around the swap.
