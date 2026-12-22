#!/usr/bin/env node
/* Writes the SQL that puts a new shop into its own empty database (README.md, go live).

     node sites/core/tools/seed-sql.mjs <site folder> --email owner@shop.com --name "First Last"

   It holds: the shop's row, the owner's row (so that they can sign in to the console), a
   row for everything that is counted, and the two places for photos. Nothing else: prices,
   people and hours stay in shop.js, and what the owner changes later is kept by the console.

   The file has the owner's email in it and is not for the repository. It goes to
   sites/core/tools/out/<shop id>.sql, a folder that tells git to ignore it. --out <file>
   puts it somewhere else; inside a git folder that place has to be ignored too.

   Safe to run twice: a row that is there already is left alone, so a count that was
   changed at the counter is never set back. Only the owner is switched on again, which is
   also the way back in when the last owner was switched off by mistake.

   A demo is refused: it runs on the device and has no database. So is a preview, with a
   sentence that says what the shop still has to confirm. No key, password or token
   is asked for, and none is written. */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import "../engine.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
const USAGE = "usage: node sites/core/tools/seed-sql.mjs <site folder> --email <owner's email> --name \"<owner's name>\" [--out <file>]";

class Refused extends Error {}

/* window.SHOP, by running shop.js on its own. */
export function readShop(place) {
  const file = fs.existsSync(place) && fs.statSync(place).isDirectory() ? path.join(place, "shop.js") : place;
  if (!fs.existsSync(file)) throw new Refused("There is no shop.js in " + place);
  const box = {};
  box.window = box;
  box.self = box;
  box.globalThis = box;
  vm.runInNewContext(fs.readFileSync(file, "utf8"), box, { timeout: 2000, filename: file });
  if (!box.SHOP) throw new Refused("shop.js does not set window.SHOP");
  return JSON.parse(JSON.stringify(box.SHOP));
}

export const whatIsEmpty = (shop) => ["hours", "phone", "email", "address", "policy", "privacyUrl"].filter((name) => shop[name] === null || shop[name] === undefined);

/* What a real shop still has to say yes to before it can go live, as a sentence, or null when that is
   all done. package.sh asks this too. */
export function whatIsOpen(shop) {
  const refused = Object.keys(shop.confirm || {}).filter((name) => shop.confirm[name] !== true);
  if (shop.preview !== true && !refused.length) return null;
  const standIns = Object.keys(shop.sample || {});
  const empty = whatIsEmpty(shop).filter((name) => !standIns.includes(name));
  return [
    "This shop is still a preview" + (refused.length ? ". It still has to confirm: " + refused.join(", ") + "." : "."),
    standIns.length ? "There is only a stand-in for: " + standIns.join(", ") + "." : "",
    empty.length ? "Still empty: " + empty.join(", ") + "." : "",
    "When the shop has said yes to all of it, change it in shop.js and set preview to false."
  ].filter(Boolean).join(" ");
}

/* A text in SQL. Only the quote is special there: standard_conforming_strings is on in every Postgres since 9.1,
   and the file switches it on itself to be sure. */
export function sqlText(value) {
  const text = String(value);
  if (/[\u0000-\u001f\u007f]/.test(text)) throw new Refused("There is a line break or a control character in: " + JSON.stringify(text));
  return "'" + text.replace(/'/g, "''") + "'";
}

function randomId(prefix) {
  return prefix + "_" + Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => LETTERS[byte & 31]).join("");
}

/* Items and pools with a number in shop.js are counted. An item that belongs to a pool is counted there. */
function countedIn(shop) {
  const things = (shop.items || []).filter((item) => !item.pool).concat(shop.pools || []);
  return things.filter((thing) => Number.isInteger(thing.stock)).map((thing) => ({ id: thing.id, left: thing.stock }));
}

export function seedSql(shop, owner) {
  if (shop.demo === true) throw new Refused("This is a demo. A demo runs on the device and has no database.");
  const open = whatIsOpen(shop);
  if (open) throw new Refused(open);
  globalThis.CoreEngine.normalize(shop); // throws a sentence that names the line when shop.js is wrong
  const email = String(owner.email || "").trim();
  const name = String(owner.name || "").trim();
  if (!/^[^\s@<>'"]+@[^\s@<>'"]+\.[^\s@<>'"]+$/.test(email) || email.length > 254) throw new Refused("The owner's email is missing or does not look like one.");
  if (!name || name.length > 80) throw new Refused("The owner's name is missing or too long.");
  const id = sqlText(shop.id);
  const stock = countedIn(shop);
  const lines = [
    "-- A new shop: " + shop.id + ". Made by seed-sql.mjs. Run it once, after schema.sql.",
    "-- It has an email address in it: keep it out of the repository.",
    "begin;",
    "set local standard_conforming_strings = on;",
    "",
    "-- One database holds one shop. Stop when there is another one in here already.",
    "do $$",
    "begin",
    "  if exists (select 1 from core.shops where shop_id <> " + id + ") then",
    "    raise exception 'There is another shop in this database. Every shop gets a project of its own.';",
    "  end if;",
    "end",
    "$$;",
    "",
    "insert into core.shops (id, shop_id) values (" + id + ", " + id + ")",
    "  on conflict (shop_id, id) do nothing;",
    "",
    "-- The first owner. Signs in to the console with a code sent to this address.",
    "insert into core.staff (id, shop_id, email, name, role, active)",
    "  values (" + [sqlText(randomId("st")), id, sqlText(email.toLowerCase()), sqlText(name), "'owner'", "true"].join(", ") + ")",
    "  on conflict (shop_id, email) where email is not null do update set role = 'owner', active = true, updated_at = now();"
  ];
  if (stock.length) {
    lines.push("", "-- What is counted, as shop.js starts it. Set the real numbers in the console before you open.",
      "insert into core.stock (id, shop_id, \"left\") values",
      stock.map((row) => "  (" + sqlText(row.id) + ", " + id + ", " + row.left + ")").join(",\n"),
      "  on conflict (shop_id, id) do nothing;");
  }
  lines.push("", "-- Two places for photos: one closed, one that anybody can open. Only on Supabase.",
    "do $$",
    "begin",
    "  if to_regclass('storage.buckets') is not null then",
    "    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values",
    "      ('core-private', 'core-private', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),",
    "      ('core-public', 'core-public', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])",
    "      on conflict (id) do nothing;",
    "    if exists (select 1 from storage.buckets where id = 'core-private' and public) then",
    "      raise exception 'The bucket core-private is open to everybody. Close it under Storage, then run this again.';",
    "    end if;",
    "  end if;",
    "end",
    "$$;",
    "commit;", "",
    "-- What you should see now: the shop, one owner, and how many things are counted.",
    "select s.id as shop, (select count(*) from core.staff where shop_id = s.id and role = 'owner' and active) as owners,",
    "  (select count(*) from core.stock where shop_id = s.id) as counted from core.shops s;", "");
  return lines.join("\n");
}

/* ---------- command line ---------- */

function readArgs(list) {
  const out = { place: null, email: null, name: null, out: null };
  for (let i = 0; i < list.length; i += 1) {
    const word = list[i];
    if (["--email", "--name", "--out"].includes(word)) {
      out[word.slice(2)] = list[i + 1] || null;
      i += 1;
    } else if (word.startsWith("--") || out.place) throw new Refused(USAGE);
    else out.place = word;
  }
  if (!out.place || !out.email || !out.name) throw new Refused(USAGE);
  return out;
}

/* Is this file one that git would take along? Outside a git folder it is not. */
function gitWouldTake(file) {
  const run = (...args) => spawnSync("git", ["-C", path.dirname(file), ...args], { encoding: "utf8" });
  const inside = run("rev-parse", "--is-inside-work-tree");
  if (inside.error || inside.status !== 0) return false;
  return run("check-ignore", "-q", file).status !== 0;
}

function outFile(asked, id) {
  if (asked) return path.resolve(asked);
  const folder = path.join(HERE, "out");
  fs.mkdirSync(folder, { recursive: true });
  // The folder ignores everything in it, itself included.
  fs.writeFileSync(path.join(folder, ".gitignore"), "*\n");
  return path.join(folder, id + ".sql");
}

function main() {
  const args = readArgs(process.argv.slice(2));
  const shop = readShop(args.place);
  const sql = seedSql(shop, args);
  const file = outFile(args.out, shop.id);
  if (gitWouldTake(file)) throw new Refused("Git does not ignore " + file + ", and it would have an email address in it. Pick a place outside the repository.");
  fs.writeFileSync(file, sql, { mode: 0o600 });
  console.log("Written: " + file);
  console.log("Open it, copy all of it into the SQL editor of the shop's own database project, and run it.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(err instanceof Refused || /^shop\.js/.test(err.message) ? err.message : err.stack);
    process.exit(1);
  }
}
