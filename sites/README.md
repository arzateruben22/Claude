# Sites

Rules for working here are in `CLAUDE.md`. How a site is built and checked is in `BUILDING.md`.

Twenty styles, five for each trade. Every one is a working site: it books or takes orders, holds or charges a card (in demo mode nothing is sent, booked or charged), keeps the client's history, and has an owner's console behind it. They share the wiring in `core/` and nothing else.

## The styles

Style names are what the showcase calls them. "Made up" means a sample shop that says so on every page. "Real" means a client: those pages run as a preview, with anything the client has not confirmed left out or marked as a sample.

Three styles for each trade are finished and in the showcase. So are the two previews for clients, MD Cleaning and Los Güeros. The rest work, but they are switched off there (`off: true` in `studio/work.js`).

| Trade | Style | Folder | Shop | | In the showcase |
|---|---|---|---|---|---|
| Barbers | Walk In | `walk-in/` | Basalt | Made up | yes |
| Barbers | Sundial | `timetable/` | Layover Barbers | Made up | yes |
| Barbers | Guard Light | `fade-district/` | Low Guard Barbers | Made up | yes |
| Barbers | Haircut Chart | `upscale-site/` | UPSCALE Members Barber Suite | Real, shown with the owner's OK | yes |
| Barbers | House Menu | `upscale/house-menu/` | UPSCALE's services | Style study | |
| Barbers | Studio | `upscale/studio/` | UPSCALE's services | Style study | |
| Car care | Paint Code | `paint-code/` | Halide Paint Studio | Made up | yes |
| Car care | Lane Board | `lane-board/` | Skylark Hand Car Wash | Made up | yes |
| Car care | Route | `route/` | Marea Mobile Detail | Made up | yes |
| Car care | Curbside | `md-cleaning/` | MD Cleaning Solutions | Real, waiting on the owner | as a preview |
| Car care | Work Order | `work-order/` | Hilltop Detail Shop | Made up | |
| Restaurants | The Room | `the-room/` | Damson | Made up | yes |
| Restaurants | Over the Coals | `over-the-coals/` | Pinquito Barbecue Co. | Made up | yes |
| Restaurants | Tray & Tongs | `tray-and-tongs/` | La Vitrina | Made up | yes |
| Restaurants | Con Todo | repo root (`index.html`, `shop.js`, `css/`, `js/`) | Taqueria Los Güeros | Real, not live, waiting on the owner | as a preview |
| Restaurants | Now Serving | `now-serving/` | Ostuni Bros. Delicatessen | Made up | |
| Spas | Cat Eye | `cat-eye/` | Slow Magnet | Made up | yes |
| Spas | The Hour | `the-hour/` | Back by One | Made up | yes |
| Spas | Stationery | `stationery/` | Marchbank | Made up | yes |
| Spas | Hot / Cold | `hot-cold/` | Rounds Bathhouse | Made up | |
| Spas | Pressure Map | `pressure-map/` | Rhomboid | Made up | |

Each folder has the site (`index.html`), the page its emailed links open (`account.html`), the owner's side (`owner.html`), every fact in one file (`shop.js`) and a `README.md` with what is sample, what is missing and where to change things. Where the pictures were made here, the scripts that make them are in the site's `tools/`.

In a demo, `account.html` has a way in without an email: the page of a sample client, with visits behind them and ahead of them.

## The rest

| Folder | What it is |
|---|---|
| `studio/` | The studio's own page and the live viewer |
| `core/` | The shared backend: booking, orders, payments, gift cards, plans, the client book, messages, the owner's console, the server. Contract in `core/API.md`, how to go live in `core/README.md` |
| `tools/` | `qa.js`, the checks every page has to pass |
| `basalt/` | The old address of UPSCALE's booking app. It sends people to `upscale-site/account.html` |
| `shawarma-queen/` | Paused, off the showcase |
| `lumevina/` on branch `claude/holiday-sale` | Lumevina, a client's live site. There is no copy of it on this branch, and it stays switched off in the showcase until its owner agrees |

## See everything

```
bash sites/studio/build.sh
python3 -m http.server 8774 --directory sites/studio/dist
```

Then open http://localhost:8774/ (the studio) or http://localhost:8774/viewer.html (every site, one at a time).

To see one site while working on it, serve the repo root (`python3 -m http.server 8080`) and open its folder, for example http://localhost:8080/sites/timetable/. Add `?demoTime=11:20` to the address to open a demo at that hour of the shop's day, and `?outcomes` to try a declined card.

Every page carries `noindex, nofollow` until its owner approves going public.
