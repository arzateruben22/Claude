# Venue texture lifetime

The regular budget, drive and soak checks keep using the original project model. This optional experiment compares that exact model to one copy of it per WebGL context. Never substitute these diagnostic totals in a budget check.

In the original Ultra portrait captures, two transitions added four textures and 48 bytes each after subtracting buffers. Those were Harbor 08 to 09 at night and Diamond 01 to 02 at night. Four placeholder textures plus a 1 × 1 drawing buffer could account for that. By Diamond 06 at noon the project counter reported 299 textures for the page while the driving renderer counted 97. The original photographs contain no context identifiers. A live second scene can also contribute real allocations.

Game.walkAhead prepares a second scene. Game.dropStaged detaches its canvas before the renderer requests a delayed context loss. A page listener can miss a lost context on a detached canvas. Conversely, a loss delivered to the page can reset the shared count for otherwise live contexts.

Run from top-speed-ultra with the browser setup used by the camera.

```sh
node tools/city-v2/diagnostic/check.mjs
node tools/city-v2/diagnostic/live.mjs --game=tests/out/city-v2/original/top-speed-ultra.html --cycles=2 --preload=6000 > tests/out/city-v2/venues.ndjson
```

The first command simulates API calls in memory. The second boots the game in Ultra, holds the clock and invokes its real staging decisions between Harbor 12 and Diamond 01. It never disposes resources itself. The extra wrappers cost CPU, so use a separate run.

| Simulated event | Stock bytes | Sum in live contexts |
|---|---:|---:|
| Detached, still live | 2,252 | 2,252 |
| Detached, confirmed lost | 2,240 | 28 |
| A different attached context lost | 12 | 28 |

Read raw, active and retired together. A live but detached context must stay counted. The alternate total drops a renderer only after a direct loss event or isContextLost(). A growing difference after confirmed release indicates an accounting discrepancy. Increasing active allocations at the same point after repeated trips warrant checking actual resource lifetimes. Neither model can measure physical device memory.
