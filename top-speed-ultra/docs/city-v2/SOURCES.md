# City v2 sources

South Harbor Boulevard at West Orangewood Avenue, first 300 m. The [Diamond west survey](DIAMOND.md) adds two outlines extracted on 2027-01-02 Pacific. Offline extraction on 2026-12-30 Pacific from the project at `55addddc679ca500d1060b7f3c93c81a285117d2`. Dates below identify the versions actually read. A commit date does not say when someone surveyed a road.

## Attribution for this extract and the overlays

© OpenStreetMap contributors. Street, junction and building data via Overture Maps Foundation, releases 2026-09-23.1 and 2026-11-18.0. Includes contributions from TomTom and Microsoft ML Buildings under ODbL 1.0, and Esri Community Maps under CC BY 4.0. Height and elevation data from USGS 3DEP and NED. The Overture excerpts were reprojected, clipped, joined, quantised and annotated for this game. The output database includes these changes. Original game geometry and design decisions are identified in [SURVEY.md](SURVEY.md).

Retain the credit with the published data, in the game's map credits and with independently distributed overlays. Make the derivative database or its documented alterations available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Retain the [OpenStreetMap copyright link](https://www.openstreetmap.org/copyright), [Overture attribution](https://docs.overturemaps.org/attribution/) and [CC BY 4.0 license link](https://creativecommons.org/licenses/by/4.0/) with the attribution. The ODbL applies to database rights. It does not license third-party art.

## Inputs

| Project path | Data date and checked-in revision | Rights and use |
| --- | --- | --- |
| `src/data/anaheim/streets-city.json` | Overture 2026-09-23.1, 2026-10-13 `6dfacc568` | OpenStreetMap contributors via Overture, ODbL 1.0. Road geometry, one-way directions, connectors and street names. The extract explicitly lacks lane counts. |
| `src/data/anaheim/slice.json` | Overture 2026-09-23.1, 2026-10-13 `6dfacc568` | Diamond west frontage only. Building outlines and height fields, OpenStreetMap contributors and Microsoft ML Buildings via Overture under ODbL 1.0. USGS 3DEP lidar heights are US public domain. No venue records used. |
| `src/data/anaheim/resort-slice.json` | Overture 2026-11-18.0, 2026-12-13 `c412dd30d` | Streets and connectors from OpenStreetMap contributors, with some transportation segments also crediting TomTom, ODbL 1.0. OpenStreetMap infrastructure, ODbL 1.0. Building records list OpenStreetMap and Microsoft ML Buildings under ODbL 1.0, Esri Community Maps under CC BY 4.0 and USGS Lidar under LicenseRef-Public-Domain-US. Used the outer and inner rings, floor and height fields, service connections, crossing and signal points, walk paths, bus stops, kerbs and parking polygons. |
| `src/data/anaheim/drive.json` | Derived game export, 2026-12-25 `a63b31970` | Above Overture and OpenStreetMap sources. Existing game keys, extent, fitted-box comparison, road widths inferred from street class, observed-signal join and speed limits. |
| `src/data/oc-network.json`, terrain only | 2026-10-09 `76bfc3ea0`, USGS acquisition dates unavailable | USGS 3DEP and National Elevation Dataset, US public domain, via AWS Terrain Tiles Terrarium zoom 13. Existing 60 m resample, quarter-metre quantisation, bilinear interpolation. See [network builder](../../tools/oc-network/README.md). |
| `owner-refs/images/chatgpt-city-pack-2026-12-29/` | Owner-supplied architectural references, 2026-12-29 | Design direction only. No pixels, textures or marks extracted into the survey or diagrams. |

These inputs were already in the game. The current slice's `licences` dictionary records providers for whole layers. It cannot identify the original contributor to an individual polygon. The extract does preserve the individual USGS height flag, encoded in [the original importer](../../tools/anaheim/build_slice.py). The Microsoft license above is the license recorded in this specific Overture release. No separate footprint download was used. No venue, land-cover, place or business data is exported.

## Limits

Public OpenStreetMap Overpass and USGS elevation point queries could not be reached from this environment. The proxy refused the connections with HTTP 403. No result from either endpoint entered the build. No independent site observations, aerial images, building plans, raw lidar returns, parcel surveys or signal timing plans were available. A mapped height can be checked against the source attribute, but eave, coping and ridge elevations cannot be recovered independently from it. The time and place of the source observations may differ between extracts.

The diagrams use original SVG primitives and the viewer's sans-serif fallback. No new photo, font file, third-party texture, service, tracking code or runtime download is required for the survey.
