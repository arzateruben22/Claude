p='src/onfoot/main.ts';s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a))
    s=s.replace(a,b)
r("import { fanClubGate, arcPlaces, FAN } from './engine/fan-club';\n","import { fanClubGate, arcPlaces, FAN } from './engine/fan-club';\nimport { openStreet, Schefller, type HouseAct } from './schefller';\n")
r("  set.rebuild(); grid.computeFree(set);\n  await stage();\n","  const schefllerDoor = openStreet(set, grid);          // (The Schefller's front doors: schefller/walk.ts)\n  set.rebuild(); grid.computeFree(set);\n  await stage();\n")
r("    dynamic = [...venue.closedOnly, ...venue.openOnly];\n","    dynamic = [...venue.closedOnly, ...venue.openOnly, schefllerDoor];\n")
r("c.occluded = (ax, az, bx, bz) => set.ray(","c.occluded = (ax, az, bx, bz) => !schefller?.inside && set.ray(")
r("  wireCrowd = (c) => {\n","  /** (2026-12-22) The Schefller's inside (schefller/index.ts), made once the frame's parts exist */\n  let schefller: Schefller | null = null;\n  wireCrowd = (c) => {\n")
r("x, grid.height(x, z) + 0.06, z)","x, player.ground(x, z) + 0.06, z)")
r("  const available = () => doings.available();\n  const doAction = (which: 1 | 2): string | null => { const a = available()[which - 1]; if","  const available = (): [ActLabel | HouseAct | null, ActLabel | HouseAct | null] => schefller?.actions() ?? doings.available();\n  const doAction = (which: 1 | 2): string | null => { const a = available()[which - 1]; if (schefller?.inside) return schefller.act(a); if")
r("return doings.act(a); };","return doings.act(a as ActLabel | null); };")
r("    if (skip || returning()) {\n","    if (!skip && schefller?.house.toCar()) { showPath(null); hud.toast('Walking to your car · hold Car to skip', 3); return true; }\n    if (skip || returning()) {\n      schefller?.house.toStreet();\n")
r("  const setView = (v?: View) =>","""  schefller = new Schefller({
    scene, camera, renderer, player, hud, door: schefllerDoor, refresh: () => refreshDynamic(), meshes: worldMeshes, quality: () => quality, people: () => PRESET[quality].people,
    reduced: () => reduced, paused: () => hud.paused, volume: () => patioSound.effectsVolume(), hour: () => clock.hour, daylight: () => env.daylight, avatar: () => person, hemi: env.hemi, toCar: () => { walkToCar(false); },
  });
  embed?.onDispose(() => schefller?.dispose());
  const setView = (v?: View) =>""")
r("    // a seat the tap lands on (the ray's first hit is on or right by it)","    const inside = schefller?.tap(ray, tWorld);\n    if (inside !== undefined) { lastTap = { kind: 'ground', id: null }; showPath(inside); hud.fadeHint(); return inside; }\n    // a seat the tap lands on (the ray's first hit is on or right by it)")
r("    player.step(stick);\n","    player.step(stick);\n    schefller?.step(Math.hypot(stick.x, stick.y) > 0.15);\n")
r("player.seat ? Math.max(-0.1, player.seat.y - 0.47) : player.y, player.z);","player.seat ? Math.max(-0.1, player.seat.y - 0.47) + (player.room ? player.y : 0) : player.y, player.z);")
r("p.group.userData.floor = grid.height(player.x, player.z);","p.group.userData.floor = player.ground(player.x, player.z);")
r("    const B = TRI_BUDGET[quality]; if","    const B = schefller?.budget()?.[1] ?? TRI_BUDGET[quality]; if")
r("    const tc = performance.now();\n    crowd.draw(camera, stats);\n","    const tc = performance.now();\n    schefller?.before();\n    if (!schefller?.blind) crowd.draw(camera, stats);\n")
r("      renderer.toneMappingExposure = outdoor;\n    }\n","      renderer.toneMappingExposure = outdoor;\n      schefller?.after();\n    }\n")
r("    updateAvatar(dt);\n    parked.update(player.x, player.z);\n","    updateAvatar(dt);\n    schefller?.frame(dt);\n    parked.update(player.x, player.z);\n")
r("    const av = available();\n    if (av[0]","    if (schefller?.inside) schefller.lights(pointLights);\n    const av = available();\n    if (av[0]")
r("const [lx, lz] = L(x, z); player.seat = null; showPath(null); const ok","const [lx, lz] = L(x, z); schefller?.house.toStreet(); player.seat = null; showPath(null); const ok")
r("    get contextRestores() { return restores; },\n    ready: false,\n","    get contextRestores() { return restores; },\n    ready: false,\n    /** (2026-12-22) The Schefller's inside: its state; `schefllerTest` builds it now and puts you or the cat somewhere */\n    schefller() { return schefller?.stats() ?? null; }, schefllerPress(id: string) { return schefller?.press(id as never) ?? null; }, get schefllerTest() { return schefller?.test ?? null; },\n")
r("    for (const { mesh, low } of detailRanges)","    schefller?.setQuality();\n    for (const { mesh, low } of detailRanges)")
open(p,'w').write(s)
