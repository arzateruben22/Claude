# Sites

Rules for working here are in `CLAUDE.md`.

One folder per site. The studio showcase (`studio/`) shows them all and copies
each one into `studio/dist/work/` when it builds.

| Folder | What it is | In the studio as | Status |
|---|---|---|---|
| `studio/` | The studio showcase and the live viewer | — | Private preview |
| `upscale-site/` | UPSCALE Members Barber Suite, the finished website | Barbers · Cut Index | Client demo, owner's OK |
| `basalt/` | UPSCALE booking app and barber dashboard (first built as BASALT) | Barbers · Cut Index (booking app, dashboard) | Client demo, owner's OK |
| `upscale/` | The three UPSCALE directions: House Menu, Cut Index, Studio | Barbers · House Menu, Studio | Style studies |
| `fade-district/` | Fade District, one-page barber site | Barbers · Guard Steel | Concept, sample data |
| `md-cleaning/` | MD Cleaning Solutions, mobile detailing | Car care · Studio Bay | Client preview, waiting on the owner |
| `shawarma-queen/` | Shawarma Queen | Off the showcase for now | Paused |
| repo root | Taqueria Los Güeros (`index.html`, `css/`, `js/`) | Restaurants · Candlelit | Client demo, not live |
| branch `claude/holiday-sale`, `lumevina/` | Lumevina | Spas · Linen | Shown on request |

## See everything

```
bash sites/studio/build.sh
python3 -m http.server 8774 --directory sites/studio/dist
```

Then open http://localhost:8774/ (the studio) or http://localhost:8774/viewer.html (every site, one at a time).

Every page carries `noindex, nofollow` until its owner approves going public.
