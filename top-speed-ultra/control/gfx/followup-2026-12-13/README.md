# Top Speed OC Ultra · December 13 follow-up

[PR #12](https://github.com/arzateruben22/Claude/pull/12) continues from `2fdea01`. The [progress entry](../../../PROJECT_OC_PROGRESS.md) gives the integrated test results. The [handoff](../../../PROJECT_OC_HANDOFF.md) separates device work, data needs and live-service work.

| What to try | Evidence |
| --- | --- |
| Measure a real phone in a signed Debug build, then profile Release with Instruments | [Device sampler and checks](device/README.md) · [physical run procedure](../../../ios-app/PERF.md) |
| Leave CA-22 in either direction for The City Drive | [Street coverage audit, on-screen notices and future import checks](ca22/README.md) |
| Take I-5 ramp 124 in Free Drive at midday and after dark | [Matched boundary frames, driver continuity and memory](approach/README.md) |
| Turn the Rossini wheel to both stops and look at shadows on crests | [Wrist, wheel, lamp and vehicle checks](cabin/README.md) |
| Run both Anaheim challenges, with and without an early red light | [Signal sweeps and complete drives](pacing/README.md) |
| Sit at the bar, step over the bench at Lot 57 and answer a patron | [Matched actions and phone interaction checks](furniture/README.md) |
| Share a photo, card or ghost on iOS | [Simulated bridge outcomes](device/README.md) · [signed device verification](../../../ios-app/README.md) |
| Test two signed members and a timed standing mile on loopback | [Club checks and 375 px captures](club/README.md) |

The images in these folders come from the game, its animation studio and its private test client. The browser runs used headless Chromium with SwiftShader. The handset memory numbers model WebGL allocations. Only a device run can establish real battery drain, operating temperature, frame pacing, total memory and iOS share-sheet behavior. The two street data gaps remain explicit transfers. No live service or app was released.
