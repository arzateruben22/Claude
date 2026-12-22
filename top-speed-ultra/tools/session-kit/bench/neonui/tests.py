import re
p='tests/regression.mjs'; s=open(p).read()
def r(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:110]); s=s.replace(a,b)
r("const openMore = (page) => page.getByRole('button', { name: 'More', exact: true }).click();",
"""// (2026-12-22, the neon menu: More is a tab and its own page; called again it goes back to Race, as the old drop-down closed)
const openMore = async (page) => { const open = await page.locator('.mp-more').count(); await page.locator(`.nx-t [data-tab="${open ? 'race' : 'more'}"]`).click(); await page.waitForSelector('.mp-more', { state: open ? 'detached' : 'visible' }); };
const openProfile = async (page) => { if (!(await page.locator('.mp-more').count())) await openMore(page); await page.locator('.mp-more').getByRole('button', { name: /^Profile/ }).click(); };""")
r("document.querySelectorAll('.dock button').forEach((b) => { if (/Bests/.test(b.textContent)) b.click(); });\n      await","document.querySelector('.mp-pb').click();   // (Bests: Race's own row since 2026-12-22)\n      await",2)
r("document.querySelectorAll('.dock button').forEach((b) => { if (/Bests/.test(b.textContent)) b.click(); });\n      return","document.querySelector('.nx-t [data-tab=\"race\"]').click();\n      return",2)
r("await page.getByRole('button', { name: 'Profile', exact: true }).first().click();","await openProfile(page);")
r("await page.locator('.dock').getByRole('button', { name: 'Profile', exact: true }).click();","await openProfile(page);",3)
r("name: 'Lifestyle', exact: true","name: 'Homes', exact: true",2)
r("await check('Lifestyle: a home","await check('Homes: a home")
r("here: document.querySelector('.dock [aria-current=\"page\"]')?.getAttribute('aria-label') }));","here: document.querySelector('.mp-bar [aria-current=\"page\"]')?.getAttribute('aria-label') }));")
r("page.locator('.mp-bar .mp-ic[aria-label=\"More\"]')","page.locator('.nx-t [data-tab=\"more\"]')")
r("await page.getByRole('button', { name: 'Garage', exact: true }).click();   // the bar's Garage toggles back","await page.locator('.nx-t [data-tab=\"race\"]').click();   // (the Race tab goes back)")
r("lookU.theme.includes('Menu theme')","!lookU.theme.includes('Menu theme')")
# one dark look
r("contrast of the selected tile in the light theme: its text on its own background (WCAG 4.5:1)","contrast of the selected tile (one dark look since 2026-12-22, on a light device too): its text on its own background (WCAG 4.5:1)")
r("await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, { timeout: 60000 });","await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 60000 });")
r("the light theme\\'s selected tile has contrast', async","the selected tile has contrast', async")
r("expect(c.alpha === 1 && c.title >= 4.5 && c.sub >= 4.5, `the light theme's selected tile:","expect(c.alpha === 1 && c.title >= 4.5 && c.sub >= 4.5, `the selected tile:")
i=s.index("  await check('themes: dark is Midnight, light is Velocity;"); j=s.index("  await check('the economy lane\\'s slots exist",i)
s=s[:i]+"""  // (2026-12-22, the owner's look B: the menu is one dark look. The choice was Midnight, Velocity or Auto until then)
  await check('the menu is one dark look on a dark and a light device; Settings has no Menu theme choice; the saved choice is kept; the in-drive HUD keeps its own ink', async () => {
    const read = () => game(page, () => ({ theme: document.documentElement.dataset.theme, ink: getComputedStyle(document.querySelector('.overlay.menu')).getPropertyValue('--ink').trim(), ground: getComputedStyle(document.querySelector('.overlay.menu')).backgroundColor,
      void: getComputedStyle(document.querySelector('.overlay.menu')).getPropertyValue('--void').trim(), hud: getComputedStyle(document.querySelector('.hud')).getPropertyValue('--ink').trim(), saved: JSON.parse(localStorage.getItem('tsu.settings')).theme }));
    const out = {};
    for (const [saved, device] of [['auto', 'dark'], ['auto', 'light'], ['light', 'light'], ['dark', 'dark']]) {
      await game(page, (t) => window.__updateSettings({ theme: t }), saved);
      await page.emulateMedia({ colorScheme: device }); await page.waitForTimeout(500);
      out[`${saved} on ${device}`] = await read();
    }
    await page.emulateMedia({ colorScheme: 'light' }); await page.screenshot({ path: path.join(OUT, 'menu-one-look-light-device-1280.png') });
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await settingsSection(page, 'graphics');
    const choice = await page.locator('.seg[aria-label="Menu theme"]').count();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.emulateMedia({ colorScheme: null });
    const all = Object.values(out);
    expect(all.every((x) => x.theme === 'dark' && x.ink === '#f6fbff' && x.void === '#030308' && x.ground === 'rgb(3, 3, 8)' && x.hud === all[0].hud), JSON.stringify(out));
    expect(out['light on light'].saved === 'light' && out['auto on dark'].saved === 'auto' && choice === 0, `saved ${JSON.stringify(all.map((x) => x.saved))}, Menu theme choices ${choice}`);
    return `dark on every device and saved choice (--ink ${all[0].ink}, ground ${all[0].ground}); no Menu theme choice; the HUD's ink ${all[0].hud}`;
  });
"""+s[j:]
r("await check('menu: START RUN is fully above the tab bar on the first view, for every tile, in the dark and the light theme'","await check('menu: START RUN is fully above the tab bar on the first view, for every tile, on a dark and a light device'")
r("await page.waitForFunction((s) => document.documentElement.dataset.theme === s, scheme, { timeout: 60000 });\n      for (const tile","await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 60000 });   // (one dark look since 2026-12-22)\n      for (const tile")
r("across 8 views (4 tiles x 2 themes)","across 4 views (2 tiles x 2 devices)")
open(p,'w').write(s)
def f(p,pairs):
    s=open(p).read()
    for a,b,n in pairs:
        assert s.count(a)==n,(p,s.count(a),a); s=s.replace(a,b)
    open(p,'w').write(s)
print(re.findall(r".*openMore = .*",open('tests/app-build.mjs').read()))
f('tests/showcase.mjs',[("await p.locator('.mp-link').filter({hasText:/^Profile$/}).first().evaluate(b=>b.click());","await p.locator('.nx-t [data-tab=\"more\"]').evaluate(b=>b.click());await p.locator('.mp-more [data-row=\"profile\"] button').evaluate(b=>b.click());",1)])
f('tests/safe-area-tour.mjs',[("  await audit('garage');\n  await page.getByRole('button', { name: 'Garage', exact: true }).first().click();","  await audit('garage');\n  await page.locator('.nx-t [data-tab=\"race\"]').click();   // (the Race tab goes back; until 2026-12-22 Garage toggled)",1)])
