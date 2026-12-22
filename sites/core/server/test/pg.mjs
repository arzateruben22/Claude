/* A fresh database for a test file.

     const db = await freshDatabase("bookings");
     const store = makeStore(db.app, "test-shop", { now });
     ...
     await db.drop();

   Gives back { name, admin, app, connect, clear, drop }:
     app            a postgres.js instance connected AS core_app. The code under test uses this one.
     admin          the superuser. Only for looking behind the scenes and for clearing up.
     connect(more)  one more instance as core_app, with other driver options: connect({ max: 20 }).
     clear()        empties every table.
     drop()         closes every connection and drops the database.

   It talks to the local test server only (127.0.0.1:54329, user postgres, no
   password), which lets every role in without one. The name of the database
   ends in the number of the process, so two runs at once do not meet. One
   left over from a run that was cut off is dropped by the next run. */

import { readFile } from "node:fs/promises";
import postgres from "postgres";

const HOST = "127.0.0.1";
const PORT = 54329;

/* The way store-pg.mjs asks to be connected (see its opening comment). */
const DRIVER = { host: HOST, port: PORT, prepare: false, fetch_types: false, onnotice: () => {} };

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

export const schemaSql = () => read("../schema.sql");

const asAdmin = (database, max) => postgres({ ...DRIVER, database, username: "postgres", max });

/* Roles belong to the whole server, so test runs that go side by side must not
   run the schema at the same moment. They queue up in the database everybody
   has. job gets a second connection there: a database can not be made or
   dropped inside a transaction, and the queue is one. */
async function oneAtATime(job) {
  const queue = asAdmin("postgres", 1);
  const root = asAdmin("postgres", 1);
  try {
    return await queue.begin(async (sql) => {
      await sql`select pg_advisory_xact_lock(hashtext('core tests: schema'))`;
      return job(root);
    });
  } finally {
    await Promise.all([queue.end(), root.end()]);
  }
}

/* Databases with this label that a run left behind when it was cut off: made
   here, by a process number, and nobody is connected to them. */
async function leftOver(root, label) {
  const rows = await root`
    select datname from pg_database d
    where datname ~ ${"^core_pg_" + label + "_[0-9]+$"}
      and not exists (select 1 from pg_stat_activity a where a.datid = d.oid)`;
  return rows.map((row) => row.datname);
}

/* Runs a whole file of SQL in one transaction, as the go-live steps do. */
export async function runSql(sql, text) {
  await sql.begin((tx) => tx.unsafe(text));
}

export async function freshDatabase(label, { schema = true } = {}) {
  if (!/^[a-z][a-z0-9_]{0,30}$/.test(label)) throw new Error("freshDatabase: the name may hold a-z, 0-9 and _ only");
  const name = "core_pg_" + label + "_" + process.pid;
  let admin;

  await oneAtATime(async (root) => {
    for (const old of await leftOver(root, label)) await root.unsafe("drop database if exists " + old + " with (force)");
    await root.unsafe("create database " + name);
    admin = asAdmin(name, 4);
    try {
      await runSql(admin, await read("./supabase-stub.sql"));
      if (schema) await runSql(admin, await schemaSql());
    } catch (err) {
      await admin.end(); // or the test process would never stop
      await root.unsafe("drop database if exists " + name + " with (force)");
      throw err;
    }
  });
  const open = [admin];

  const connect = (more) => {
    const sql = postgres({ ...DRIVER, database: name, username: "core_app", max: 10, ...more });
    open.push(sql);
    return sql;
  };

  const clear = async () => {
    const tables = await admin`select relname from pg_class where relnamespace = 'core'::regnamespace and relkind = 'r'`;
    await admin.unsafe("truncate " + tables.map((t) => "core." + t.relname).join(", "));
  };

  const drop = async () => {
    await Promise.all(open.map((sql) => sql.end({ timeout: 5 })));
    const last = asAdmin("postgres", 1);
    try {
      await last.unsafe("drop database if exists " + name + " with (force)");
    } finally {
      await last.end();
    }
  };

  return { name, admin, app: connect(), connect, clear, drop };
}
