// (tests) the owner's test build wears a body nothing offers, the OC Monarch, from the moment the page can: Game.tryBody lasts as
// long as the page and is written nowhere, so it is asked again on every load. `await page.addInitScript(tryOn, 'oc_monarch')`.
export const tryOn = (body) => { if (window !== window.top) return; const t = setInterval(() => { try { if (window.__game?.tryBody?.(body) === body) clearInterval(t); } catch { /* the page is not up yet */ } }, 20); };
