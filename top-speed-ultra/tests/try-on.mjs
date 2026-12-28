// (tests) the owner's test build wears a body nothing offers, the OC Monarch, from the moment the page can: Game.tryBody lasts as
// long as the page and is written nowhere, so it is asked again on every load. `await page.addInitScript(tryOn, 'oc_monarch')`.
export const tryOn = (body) => { if (window !== window.top) return; const t = setInterval(() => { try { if (window.__game?.tryBody?.(body) === body) clearInterval(t); } catch { /* the page is not up yet */ } }, 20); };
/** the artifact page has no charset of its own (the site that shows it adds one): opened from disk its signs came out as "a-EUR". It
 *  has no viewport either, so a phone's page was laid out 980 points wide. A twin that says both */
export async function asUtf8(file) {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), html = fs.readFileSync(file, 'utf8'); if (/<meta charset/i.test(html.slice(0, 600))) return file;
  const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oc-page-')), 'page.html'); fs.writeFileSync(to, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' + html); process.on('exit', () => fs.rmSync(path.dirname(to), { recursive: true, force: true })); return to;
}
