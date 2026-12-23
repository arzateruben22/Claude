// For the server tests: a throwaway local Postgres with this folder's migrations, and a small client for it (the wire
// protocol's simple queries over a unix socket; no dependency), so a test can hold as many real connections as it likes and
// have them race. Postgres refuses to run as root: as root, the server runs as the postgres user. Never a real project.
import { execFileSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const bin = process.env.PG_BIN ?? '/usr/lib/postgresql/16/bin';
export const havePostgres = () => existsSync(join(bin, 'initdb'));

/** one connection: q(sql) → the last statement's rows, each an array of strings (null for null). Rejects with the server's
 *  error, `code` its SQLSTATE. One query at a time; later ones wait their turn. */
export async function connect(dir, port, database = 'store') {
  const sock = createConnection(`${dir}/.s.PGSQL.${port}`);
  await new Promise((res, rej) => { sock.once('connect', res); sock.once('error', rej); });
  let buf = Buffer.alloc(0), rows = [], error = null, waiting = null, dead = null;
  const settle = () => { const w = waiting; waiting = null; if (error) w?.rej(error); else w?.res(rows); };
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 5) {
      const type = String.fromCharCode(buf[0]), len = buf.readInt32BE(1);
      if (buf.length < len + 1) return;
      const m = buf.subarray(5, len + 1); buf = buf.subarray(len + 1);
      if (type === 'T') rows = [];                                   // a new result: keep only the last statement's
      else if (type === 'D') {
        const row = []; let at = 2;
        for (let i = 0; i < m.readInt16BE(0); i++) { const n = m.readInt32BE(at); at += 4; if (n < 0) row.push(null); else { row.push(m.toString('utf8', at, at + n)); at += n; } }
        rows.push(row);
      } else if (type === 'E') {
        const f = {}; for (const part of m.toString('utf8').split('\0')) if (part) f[part[0]] = part.slice(1);
        error = Object.assign(new Error(f.M), { code: f.C, detail: f.D });
      } else if (type === 'Z') settle();                              // ready for the next query
    }
  });
  const lost = (e) => { dead = e ?? new Error('connection closed'); error = dead; settle(); };
  sock.on('error', lost); sock.on('close', () => lost());
  const params = Buffer.from(`user\0postgres\0database\0${database}\0\0`), head = Buffer.alloc(8);
  head.writeInt32BE(8 + params.length, 0); head.writeInt32BE(196608, 4);
  await new Promise((res, rej) => { waiting = { res, rej }; sock.write(Buffer.concat([head, params])); });
  let chain = Promise.resolve();
  return {
    q(sql) {
      const run = chain.then(() => new Promise((res, rej) => {
        if (dead) return rej(dead);
        rows = []; error = null; waiting = { res, rej };
        const s = Buffer.from(sql + '\0'), h = Buffer.alloc(5); h[0] = 0x51; h.writeInt32BE(4 + s.length, 1);
        sock.write(Buffer.concat([h, s]));
      }));
      chain = run.catch(() => {});
      return run;
    },
    close() { sock.destroy(); },
  };
}

/** a fresh database, stubbed like a Supabase project, with these migrations run twice */
export async function startPostgres(migrations) {
  const dir = mkdtempSync(join(tmpdir(), 'oc-founder-')), port = 55000 + Math.floor(Math.random() * 900), root = process.getuid?.() === 0;
  const id = (f) => Number(execFileSync('id', [f, 'postgres'], { encoding: 'utf8' }));
  if (root) chownSync(dir, id('-u'), id('-g'));
  const pg = (tool, ...a) => (root ? execFileSync('runuser', ['-u', 'postgres', '--', join(bin, tool), ...a], { stdio: 'pipe' }) : execFileSync(join(bin, tool), a, { stdio: 'pipe' }));
  let up = false;
  const stop = () => { if (up) { up = false; try { pg('pg_ctl', '-D', join(dir, 'data'), 'stop', '-m', 'fast'); } catch { /* already down */ } } rmSync(dir, { recursive: true, force: true }); };
  process.on('exit', stop);
  pg('initdb', '-D', join(dir, 'data'), '-A', 'trust', '-U', 'postgres', '-N');
  pg('pg_ctl', '-D', join(dir, 'data'), '-o', `-p ${port} -k ${dir} -c listen_addresses= -c max_connections=160 -c fsync=off`, '-l', join(dir, 'log'), '-w', 'start');
  up = true;
  const first = await connect(dir, port, 'postgres');
  await first.q('create database store'); first.close();
  const db = await connect(dir, port);
  await db.q(readFileSync(join(here, 'stub-supabase.sql'), 'utf8'));
  for (const m of migrations) for (let i = 0; i < 2; i++) await db.q(readFileSync(join(here, '..', 'migrations', m), 'utf8'));
  return { db, connect: () => connect(dir, port), stop };
}
