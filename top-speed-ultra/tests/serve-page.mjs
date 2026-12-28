// One built page over http://localhost, as players get it. A test that reloads or kills its page must not open it as file://: headless
// Chromium can hand such a page an empty storage afterwards, the profile and all (v116 too, 2026-12-27), and never does over http.
import http from 'node:http';
import { readFileSync } from 'node:fs';
/** { url, close } */
export async function servePage(file) {
  const page = readFileSync(file), srv = http.createServer((q, r) => { const ok = q.url.split(/[?#]/)[0] === '/'; r.writeHead(ok ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); r.end(ok ? page : ''); });
  await new Promise((done) => srv.listen(0, '127.0.0.1', done));
  return { url: `http://localhost:${srv.address().port}/`, close: () => srv.close() };
}
