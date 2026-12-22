/* The storage interface (API.md section 7) on Postgres.

   All the SQL of the core is in this file, and schema.sql makes the tables it
   talks to. ../test/store-contract.mjs says how it must behave, to the
   smallest question; store-local.js passes the same suite on the device.

     import postgres from "postgres";              // Deno: "npm:postgres@3"
     import { makeStore } from "./store-pg.mjs";
     const sql = postgres(CORE_DB_URL, { prepare: false, fetch_types: false, max: 3, idle_timeout: 20 });
     const store = makeStore(sql, "my-shop");

   HOW THE CALLER MUST SET UP THE DRIVER

   Connect as core_app, never as the owner of the database: the rules in
   schema.sql hold for core_app. Behind Supabase's pooler in transaction mode
   (port 6543) two statements in a row may land on two different connections,
   unless they are in one transaction. So:
     prepare: false       a named prepared statement lives on one connection only.
     fetch_types: false   saves a question on every new connection. Not needed here.
   and never "set" anything on a connection. This file does its part: every
   statement runs inside a transaction, and that transaction starts by naming
   the shop with set_config(..., true), which ends with it. The next user of
   the same connection, for whichever shop, starts with no shop named.

   HOW IT IS KEPT SAFE

   - Every value is a bound parameter. It is sent as text and cast by the
     statement, so neither the driver nor the server ever guesses a type.
   - Table and field names come from tables.js and from nowhere else. A name
     that is not there is refused before any SQL is made.
   - Every table is called by its full name, core.<table>.
   - The shop is in every WHERE, and row level security asks for it again.
   - An error from the database is not passed on as it is: the driver hangs
     the values on it, and they could end up in a log. What comes out names
     the table, the rule and Postgres' own five-letter code, no values.

   INSIDE A TRANSACTION

   Postgres gives up on a whole transaction after one failed statement. So
   every write inside store.tx gets a savepoint of its own, and a clash that
   the caller catches costs nothing else. The statements of one transaction
   run one after another, in the order they were asked for, also when the
   caller does not wait for each. Inside store.tx use the tx that is handed
   over, never the store itself: the store would take a second connection,
   which knows nothing of this transaction and may wait for it for ever.

   When Postgres breaks off a whole store.tx because two of them got in each
   other's way (a deadlock, or a serialization failure), it is run again, up
   to 3 times. So fn may run more than once, and must change nothing outside
   the database: talk to the payment provider after it, not in it. */

import "../tables.js";

const T = globalThis.CoreTables;

const RUN_AGAIN = 3;
const SERIALIZATION_FAILURE = "40001";
const DEADLOCK = "40P01";
const UNIQUE_VIOLATION = "23505";
const EXCLUSION_VIOLATION = "23P01";

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
const TIME_MIN = Date.parse("0001-01-01T00:00:00.000Z");
const TIME_MAX = Date.parse("9999-12-31T23:59:59.999Z");

// Fields the store looks after itself. A patch can not change them.
const OWN_FIELDS = ["id", "shop_id", "created_at", "updated_at"];

const COMPARE = { gte: ">=", gt: ">", lte: "<=", lt: "<" };
const OPERATORS = ["in", "gte", "gt", "lte", "lt", "ne", "has"];

const CAST = {
  text: "text", int: "integer", num: "double precision", bool: "boolean",
  time: "timestamptz", date: "date", json: "jsonb"
};


/* ---------- errors ---------- */

/* A bug in the caller. It has no operation code, so CoreOps.call answers "server". */
function misuse(message) {
  const err = new Error("store: " + message);
  err.name = "StoreError";
  return err;
}

/* An expected failure, with a code the operations know. */
function refusal(code, message, more) {
  return Object.assign(new Error("store: " + message), { name: "StoreError", code }, more);
}

/* What the driver throws when the server refuses a statement. The driver is
   not imported here, so it is known by its name. */
function isDatabaseError(err) {
  return Boolean(err) && err.name === "PostgresError";
}

/* Turn a database error into one of ours. Anything else is passed on untouched:
   what a caller throws inside a tx must come out as the very same thing. */
function translate(err) {
  if (!isDatabaseError(err)) return err;
  const table = T.names.includes(err.table_name) ? err.table_name : null;
  if (err.code === UNIQUE_VIOLATION && table) {
    const field = describe(table).clashes[err.constraint_name];
    if (field) return refusal("conflict", field + " is already used in " + table, { field });
  }
  if (err.code === EXCLUSION_VIOLATION && table === "reservations") return slotTaken();
  const about = [table, err.constraint_name].filter(Boolean).join(", ");
  const out = misuse("the database refused a statement (" + err.code + (about ? ": " + about : "") + ")");
  out.pg = err.code;
  return out;
}

function slotTaken() {
  return refusal("slot_taken", "that time is taken");
}


/* ---------- tables and values ---------- */

const quote = (name) => "\"" + name + "\"";

/* How each type is read, so that what arrives is the plain value of tables.js. */
const READ = {
  text: (col) => col,
  int: (col) => col,
  num: (col) => col,
  bool: (col) => col,
  // Exact: extract() gives a decimal number, and whole milliseconds fit a double.
  time: (col) => "floor(extract(epoch from " + col + ") * 1000)::double precision",
  date: (col) => "to_char(" + col + ", 'YYYY-MM-DD')",
  json: (col) => col + "::text"
};
const PARSE = {
  text: (v) => v,
  int: Number,
  num: Number,
  bool: (v) => v,
  time: Number,
  date: (v) => v,
  json: JSON.parse
};

const described = new Map();

/* Everything the statements need to know about a table, worked out once from tables.js. */
function describe(table) {
  if (typeof table !== "string" || !T.names.includes(table)) throw misuse("there is no table " + JSON.stringify(table));
  let d = described.get(table);
  if (d) return d;
  const types = new Map(Object.entries(T.fields(table)));
  const fields = [...types.keys()];
  const clashes = { [table + "_pkey"]: "id" };
  for (const list of T.tables[table].unique || []) {
    // The names schema.sql gives its unique indexes.
    clashes[table + "_" + list.join("_") + "_key"] = list[list.length - 1];
  }
  d = {
    table,
    name: "core." + quote(table),
    prefix: T.tables[table].prefix,
    append: T.tables[table].append === true,
    defaults: T.tables[table].defaults || {},
    types,
    fields,
    clashes,
    columns: fields.map(quote).join(", "),
    read: fields.map((f) => READ[types.get(f)](quote(f))).join(", ")
  };
  described.set(table, d);
  return d;
}

function typeOf(d, field) {
  const type = typeof field === "string" ? d.types.get(field) : undefined;
  if (!type) throw misuse("there is no field " + JSON.stringify(field) + " in " + d.table);
  return type;
}

/* Text that Postgres can hold: no null byte, no half of a surrogate pair. */
function storable(text) {
  return !text.includes("\u0000") && !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text);
}

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001") return false;
  const ms = Date.parse(value + "T00:00:00.000Z");
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

const isInt = (value) => Number.isInteger(value) && value >= INT_MIN && value <= INT_MAX;

function jsonText(value) {
  if (value === null || typeof value !== "object" || value instanceof Date) return undefined;
  const text = JSON.stringify(value);
  // Look at the texts themselves: in JSON a null byte is written as an escape, and so is half a pair.
  let fine = typeof text === "string";
  JSON.parse(fine ? text : "null", (key, v) => {
    if (!storable(key) || (typeof v === "string" && !storable(v))) fine = false;
    return v;
  });
  return fine ? text : undefined;
}

/* The text a value is sent as, or undefined when it does not fit the type. */
const WRITE = {
  text: (v) => (typeof v === "string" && storable(v) ? v : undefined),
  int: (v) => (isInt(v) ? String(v) : undefined),
  num: (v) => (Number.isFinite(v) ? String(v) : undefined),
  bool: (v) => (typeof v === "boolean" ? String(v) : undefined),
  time: (v) => (Number.isInteger(v) && v >= TIME_MIN && v <= TIME_MAX ? new Date(v).toISOString() : undefined),
  date: (v) => (isDate(v) ? v : undefined),
  json: jsonText
};

function encode(type, value, label) {
  if (value === null) return null;
  const text = WRITE[type](value);
  // The value itself stays out of the message: it may be somebody's name.
  if (text === undefined) throw misuse(label + " was given a value that is not a valid " + type);
  return text;
}

/* The parameters of one statement. add() keeps a value and gives back its place in the SQL. */
class Params {
  constructor() {
    this.values = [];
  }

  add(type, value, label) {
    this.values.push(encode(type, value, label));
    return "$" + this.values.length + "::text::" + CAST[type];
  }

  /* A value for a field of a table. */
  field(d, field, value) {
    return this.add(typeOf(d, field), value, d.table + "." + field);
  }

  /* A list of values as one parameter, however long it is. Gives back a Postgres array. */
  list(d, field, values) {
    const type = typeOf(d, field);
    this.values.push(JSON.stringify(values.map((v) => encode(type, v, d.table + "." + field))));
    return "array(select x::" + CAST[type] + " from jsonb_array_elements_text($" + this.values.length + "::text::jsonb) as t(x))";
  }
}

function toRow(d, values) {
  const row = {};
  d.fields.forEach((field, i) => {
    row[field] = values[i] === null ? null : PARSE[d.types.get(field)](values[i]);
  });
  return row;
}

/* 20 characters from a-z and 2-7, from the system's random source. */
function randomId(prefix) {
  const letters = "abcdefghijklmnopqrstuvwxyz234567";
  let out = prefix + "_";
  for (const byte of crypto.getRandomValues(new Uint8Array(20))) out += letters[byte & 31];
  return out;
}


/* ---------- filters ---------- */

function isOperators(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date);
}

function equalSql(d, field, value, params) {
  if (value === undefined) throw misuse("undefined as a filter on " + d.table + "." + field);
  if (value === null) return quote(field) + " is null";
  if (typeOf(d, field) === "json") throw misuse(d.table + "." + field + " is json: it can only be compared with null");
  return quote(field) + " = " + params.field(d, field, value);
}

function inSql(d, field, list, params) {
  if (!Array.isArray(list)) throw misuse("a list is needed for " + d.table + "." + field);
  if (list.includes(undefined)) throw misuse("undefined in a list for " + d.table + "." + field);
  if (typeOf(d, field) === "json") {
    if (list.length === 1 && list[0] === null) return quote(field) + " is null";
    throw misuse(d.table + "." + field + " is json: it can only be compared with null");
  }
  const values = list.filter((v) => v !== null);
  const sql = quote(field) + " = any (" + params.list(d, field, values) + ")";
  return values.length === list.length ? sql : "(" + sql + " or " + quote(field) + " is null)";
}

/* The search is lowered here and the field there. Both follow the Unicode tables
   ("und-x-icu" is the plain Unicode collation), whatever language the database is
   set to, so "GÜE" finds "Los Güeros" here as it does on the device. strpos knows
   no wildcards. */
function hasSql(d, field, text, params) {
  if (typeOf(d, field) !== "text") throw misuse("has needs a text field, and " + d.table + "." + field + " is not one");
  if (typeof text !== "string" || text.length < 2) throw misuse("has needs a text of 2 characters or more");
  return "strpos(lower(" + quote(field) + " collate \"und-x-icu\"), " + params.add("text", text.toLowerCase(), d.table + "." + field) + ") > 0";
}

function operatorSql(d, field, op, value, params) {
  if (value === undefined) throw misuse("undefined as a filter on " + d.table + "." + field);
  if (op === "has") return hasSql(d, field, value, params);
  const type = typeOf(d, field);
  if (type === "json" && !(op === "ne" && value === null)) throw misuse(d.table + "." + field + " is json: it can only be compared with null");
  if (op === "in") return inSql(d, field, value, params);
  if (op === "ne") return value === null ? quote(field) + " is not null" : quote(field) + " is distinct from " + params.field(d, field, value);
  // "C" compares text letter code by letter code, on any database.
  return quote(field) + (type === "text" ? " collate \"C\" " : " ") + COMPARE[op] + " " + params.field(d, field, value);
}

function whereSql(d, where, params) {
  if (where !== undefined && where !== null && !isOperators(where)) throw misuse("the filter of find must be an object");
  const parts = [];
  for (const [field, value] of Object.entries(where || {})) {
    typeOf(d, field);
    if (!isOperators(value)) {
      parts.push(equalSql(d, field, value, params));
      continue;
    }
    const ops = Object.keys(value);
    if (!ops.length) throw misuse("an empty filter on " + d.table + "." + field);
    for (const op of ops) {
      if (!OPERATORS.includes(op)) throw misuse("there is no operator " + JSON.stringify(op));
      parts.push(operatorSql(d, field, op, value[op], params));
    }
  }
  return parts;
}

/* A guard is simpler than a filter: a value, or a list of values. */
function guardSql(d, guard, params) {
  if (guard === undefined || guard === null) return [];
  if (!isOperators(guard)) throw misuse("the guard of update must be an object");
  return Object.entries(guard).map(([field, value]) => {
    typeOf(d, field);
    return Array.isArray(value) ? inSql(d, field, value, params) : equalSql(d, field, value, params);
  });
}

function orderSql(d, order) {
  // The last two make the order the same every time.
  const last = "created_at, id collate \"C\"";
  if (order === undefined || order === null) return last;
  const down = typeof order === "string" && order.startsWith("-");
  const field = down ? order.slice(1) : order;
  const type = typeOf(d, field);
  if (type === "json") throw misuse("find can not be ordered by " + d.table + "." + field + ", which is json");
  return quote(field) + (type === "text" ? " collate \"C\"" : "") + (down ? " desc" : "") + " nulls last, " + last;
}


/* ---------- the statements ----------
   Each function runs on `q`, a driver handle inside a transaction that has
   already named the shop. `ctx` is { shopId, now }. */

async function run(q, text, params) {
  return q.unsafe(text, params.values).values();
}

const shopSql = (ctx, params) => "shop_id = " + params.add("text", ctx.shopId, "shop_id");

function clockNow(ctx) {
  const at = ctx.now();
  if (WRITE.time(at) === undefined) throw misuse("the clock must give whole milliseconds");
  return at;
}

function changeable(table) {
  const d = describe(table);
  if (d.append) throw misuse(table + " is append-only: rows are added and never changed or removed");
  return d;
}

/* The whole row as it will be stored: unknown fields refused, defaults and stamps filled in. */
function completeRow(ctx, d, given) {
  if (!isOperators(given)) throw misuse("a row must be an object");
  for (const field of Object.keys(given)) typeOf(d, field);
  const at = clockNow(ctx);
  const row = {};
  for (const field of d.fields) {
    let value = given[field];
    if (value === undefined || value === null) value = field in d.defaults ? d.defaults[field] : null;
    row[field] = value;
  }
  if (row.id === null) {
    if (!d.prefix) throw misuse(d.table + " needs an id");
    row.id = randomId(d.prefix);
  }
  row.shop_id = ctx.shopId;
  row.created_at = given.created_at === undefined || given.created_at === null ? at : given.created_at;
  row.updated_at = at;
  return row;
}

async function insertRow(q, d, row, condition, params) {
  const values = d.fields.map((field) => params.field(d, field, row[field])).join(", ");
  const rows = await run(q,
    "insert into " + d.name + " (" + d.columns + ") select " + values + (condition ? " where " + condition : "") + " returning " + d.read, params);
  return rows.length ? toRow(d, rows[0]) : null;
}

async function getRow(ctx, q, table, id) {
  const d = describe(table);
  if (id === null || id === undefined) return null;
  const params = new Params();
  const rows = await run(q, "select " + d.read + " from " + d.name + " where " + shopSql(ctx, params) + " and id = " + params.field(d, "id", id), params);
  return rows.length ? toRow(d, rows[0]) : null;
}

async function findRows(ctx, q, table, where, options) {
  const d = describe(table);
  const { order, limit } = options || {};
  const params = new Params();
  const parts = [shopSql(ctx, params), ...whereSql(d, where, params)];
  let text = "select " + d.read + " from " + d.name + " where " + parts.join(" and ") + " order by " + orderSql(d, order);
  if (limit !== undefined && limit !== null) {
    if (!isInt(limit) || limit < 0) throw misuse("limit must be a whole number from 0 up");
    text += " limit " + params.add("int", limit, "limit");
  }
  return Array.from(await run(q, text, params), (values) => toRow(d, values));
}

async function updateRow(ctx, q, table, id, patch, guard) {
  const d = changeable(table);
  if (!isOperators(patch)) throw misuse("a patch must be an object");
  const params = new Params();
  const sets = [];
  for (const [field, given] of Object.entries(patch)) {
    typeOf(d, field);
    if (OWN_FIELDS.includes(field) || given === undefined) continue;
    const value = given === null && field in d.defaults ? d.defaults[field] : given;
    sets.push(quote(field) + " = " + params.field(d, field, value));
  }
  sets.push("updated_at = " + params.add("time", clockNow(ctx), "updated_at"));
  const parts = guardSql(d, guard, params);
  if (id === null || id === undefined) return null;
  parts.unshift(shopSql(ctx, params), "id = " + params.field(d, "id", id));
  const rows = await run(q, "update " + d.name + " set " + sets.join(", ") + " where " + parts.join(" and ") + " returning " + d.read, params);
  return rows.length ? toRow(d, rows[0]) : null;
}

async function bumpField(ctx, q, table, id, field, delta, options) {
  const d = changeable(table);
  if (typeOf(d, field) !== "int") throw misuse(table + "." + field + " is not a whole-number field");
  const min = options ? options.min : undefined;
  const params = new Params();
  if (delta === null || delta === undefined) throw misuse("bump needs an amount");
  // Added up as bigint, so that a sum past the largest integer is refused by the column, not wrapped.
  const sum = "coalesce(" + quote(field) + ", 0)::bigint + " + params.add("int", delta, "the amount of bump");
  const sets = quote(field) + " = " + sum + ", updated_at = " + params.add("time", clockNow(ctx), "updated_at");
  const parts = [shopSql(ctx, params)];
  if (min !== undefined && min !== null) parts.push(sum + " >= " + params.add("int", min, "min"));
  if (id === null || id === undefined) return null;
  parts.push("id = " + params.field(d, "id", id));
  const rows = await run(q, "update " + d.name + " set " + sets + " where " + parts.join(" and ") + " returning " + d.read, params);
  return rows.length ? toRow(d, rows[0]) : null;
}

async function removeRow(ctx, q, table, id) {
  const d = changeable(table);
  if (id === null || id === undefined) return;
  const params = new Params();
  await run(q, "delete from " + d.name + " where " + shopSql(ctx, params) + " and id = " + params.field(d, "id", id), params);
}

/* Wait until no other transaction holds the same key, and hold it until this one ends.
   The key is turned into the 64-bit number Postgres wants. Two different keys that gave
   the same number would only wait for each other; nothing would go wrong. */
async function takeLock(ctx, q, kind, key) {
  const params = new Params();
  const name = params.add("text", JSON.stringify([kind, ctx.shopId, key]), "a lock key");
  await run(q, "select pg_advisory_xact_lock(hashtextextended(" + name + ", 0))::text", params);
}

/* The lock is a statement of its own, before the count: a statement sees what was
   committed when it began, so one that waited and counted in one go could count too few.
   Resources are locked in one fixed order, so two calls never wait for each other. */
async function reserveRows(ctx, q, given) {
  if (!Array.isArray(given)) throw misuse("reserve needs a list of rows");
  const d = describe("reservations");
  const rows = given.map((one) => {
    const row = completeRow(ctx, d, one);
    if (row.resource_id === null || row.start_at === null || row.end_at === null) throw misuse("a reservation needs a resource, a start and an end");
    if (!(row.end_at > row.start_at)) throw misuse("a reservation must end after it starts");
    if (!(row.units >= 1) || !(row.capacity >= 1)) throw misuse("units and capacity must be 1 or more");
    row.exclusive = row.capacity === 1;
    return row;
  });
  for (const resource of [...new Set(rows.map((r) => r.resource_id))].sort()) await takeLock(ctx, q, "reserve", resource);

  const out = [];
  for (const row of rows) {
    const params = new Params();
    const used = "select coalesce(sum(units), 0) from " + d.name +
      " where " + shopSql(ctx, params) + " and active and resource_id = " + params.field(d, "resource_id", row.resource_id) +
      " and start_at < " + params.field(d, "end_at", row.end_at) + " and end_at > " + params.field(d, "start_at", row.start_at);
    const fits = "(" + used + ") + " + params.field(d, "units", row.units) + " <= " + params.field(d, "capacity", row.capacity);
    // Rows of this call that are already in count too. A row that does not fit undoes them all.
    const made = await insertRow(q, d, row, fits, params);
    if (!made) throw slotTaken();
    out.push(made);
  }
  return out;
}

async function releaseBooking(ctx, q, bookingId) {
  if (bookingId === null || bookingId === undefined || bookingId === "") return; // a block has no booking
  const d = describe("reservations");
  const params = new Params();
  await run(q, "update " + d.name + " set active = false, updated_at = " + params.add("time", clockNow(ctx), "updated_at") +
    " where " + shopSql(ctx, params) + " and active and booking_id = " + params.field(d, "booking_id", bookingId), params);
}

/* Order lines as { item id: pieces }, lines for the same item added up. */
function countLines(lines) {
  if (!Array.isArray(lines)) throw misuse("stock needs a list of lines");
  const wanted = new Map();
  for (const line of lines) {
    if (!line || WRITE.text(line.id) === undefined) throw misuse("a stock line needs an id");
    if (!isInt(line.qty) || line.qty < 1) throw misuse("qty must be a whole number above zero");
    const sum = (wanted.get(line.id) || 0) + line.qty;
    if (!isInt(sum)) throw misuse("too many pieces of one item");
    wanted.set(line.id, sum);
  }
  return wanted;
}

/* Lock the rows (in one fixed order, so two orders never wait for each other), look, then take. */
async function takeStock(ctx, q, lines) {
  const wanted = countLines(lines);
  if (!wanted.size) return;
  const d = describe("stock");
  const params = new Params();
  const rows = await run(q, "select id, \"left\", sold_out from " + d.name + " where " + shopSql(ctx, params) +
    " and id = any (" + params.list(d, "id", [...wanted.keys()]) + ") order by id collate \"C\" for update", params);

  const short = [];
  const taken = new Map();
  for (const [id, left, soldOut] of rows) {
    if (soldOut) short.push({ id, left: 0 });
    else if (left !== null && left < wanted.get(id)) short.push({ id, left });
    else if (left !== null) taken.set(id, -wanted.get(id));
  }
  if (short.length) throw refusal("sold_out", "too few left", { items: short });
  await moveStock(ctx, q, taken);
}

async function moveStock(ctx, q, deltas) {
  if (!deltas.size) return;
  const d = describe("stock");
  // Locked in order here too, for giveStock, which has not looked at the rows before.
  const lock = new Params();
  await run(q, "select id from " + d.name + " where " + shopSql(ctx, lock) +
    " and id = any (" + lock.list(d, "id", [...deltas.keys()]) + ") order by id collate \"C\" for update", lock);
  const params = new Params();
  const moves = JSON.stringify([...deltas].map(([id, delta]) => ({ id, delta })));
  params.values.push(moves);
  await run(q, "update " + d.name + " as s set \"left\" = s.\"left\" + m.delta, updated_at = " + params.add("time", clockNow(ctx), "updated_at") +
    " from jsonb_to_recordset($1::text::jsonb) as m(id text, delta integer)" +
    " where s." + shopSql(ctx, params) + " and s.id = m.id and s.\"left\" is not null", params);
}

function named(value, what) {
  if (typeof value !== "string" || value === "" || !storable(value)) throw misuse(what + " must be a text that is not empty");
  return value;
}

async function nextNumber(ctx, q, name) {
  named(name, "a counter name");
  const params = new Params();
  const at = clockNow(ctx);
  const rows = await run(q, "insert into core.counters as c (id, shop_id, created_at, updated_at, value) values (" +
    [params.add("text", name, "id"), params.add("text", ctx.shopId, "shop_id"), params.add("time", at, "created_at"), params.add("time", at, "updated_at"), "1"].join(", ") +
    ") on conflict (shop_id, id) do update set value = coalesce(c.value, 0) + 1, updated_at = excluded.updated_at returning value", params);
  return Number(rows[0][0]);
}

/* One statement, so many at once are counted one by one. The count stops growing just
   past the limit, so a flood can not run it up to the largest integer. */
async function hitLimit(ctx, q, key, windowSeconds, max) {
  named(key, "a limiter key");
  if (!isInt(windowSeconds) || windowSeconds < 1) throw misuse("the window must be a whole number of seconds");
  if (!isInt(max) || max < 0 || max === INT_MAX) throw misuse("max must be a whole number from 0 up");
  const params = new Params();
  const at = clockNow(ctx);
  const values = [params.add("text", key, "id"), params.add("text", ctx.shopId, "shop_id"), params.add("time", at, "created_at"),
    params.add("time", at, "updated_at"), params.add("time", at, "window_start"), "1"].join(", ");
  const over = "(r.window_start is null or r.window_start <= " + params.add("time", at - windowSeconds * 1000, "window_start") + ")";
  const rows = await run(q, "insert into core.rate as r (id, shop_id, created_at, updated_at, window_start, count) values (" + values + ")" +
    " on conflict (shop_id, id) do update set updated_at = excluded.updated_at," +
    " window_start = case when " + over + " then excluded.window_start else r.window_start end," +
    " count = case when " + over + " then 1 else least(coalesce(r.count, 0), " + params.add("int", max, "max") + ") + 1 end" +
    " returning count", params);
  return Number(rows[0][0]) <= max;
}


/* ---------- transactions ---------- */

/* Things to do one after another, in the order they came, whether or not the caller waits. */
class Line {
  constructor() {
    this.tail = Promise.resolve();
  }

  push(job) {
    const done = this.tail.then(job);
    this.tail = done.then(() => {}, () => {});
    return done;
  }

  async empty() {
    let seen;
    do {
      seen = this.tail;
      await seen;
    } while (seen !== this.tail);
  }
}

/* The methods of section 7. `read` and `write` run a job on a driver handle:
   outside a tx each in a transaction of its own, inside one in that one.
   Every method is async, so a misuse is always a rejected promise. */
function methods(ctx, read, write, tx, lock) {
  return {
    tx,
    lock,
    get: async (table, id) => read((q) => getRow(ctx, q, table, id)),
    find: async (table, where, options) => read((q) => findRows(ctx, q, table, where, options)),
    insert: async (table, row) => {
      const d = describe(table);
      const full = completeRow(ctx, d, row);
      return write((q) => insertRow(q, d, full, null, new Params()));
    },
    update: async (table, id, patch, guard) => write((q) => updateRow(ctx, q, table, id, patch, guard)),
    bump: async (table, id, field, delta, options) => write((q) => bumpField(ctx, q, table, id, field, delta, options)),
    remove: async (table, id) => write((q) => removeRow(ctx, q, table, id)),
    reserve: async (rows) => write((q) => reserveRows(ctx, q, rows)),
    release: async (bookingId) => write((q) => releaseBooking(ctx, q, bookingId)),
    takeStock: async (lines) => write((q) => takeStock(ctx, q, lines)),
    giveStock: async (lines) => write((q) => moveStock(ctx, q, countLines(lines))),
    next: async (name) => write((q) => nextNumber(ctx, q, name)),
    hit: async (key, windowSeconds, max) => write((q) => hitLimit(ctx, q, key, windowSeconds, max))
  };
}

function mustBeFunction(fn) {
  if (typeof fn !== "function") throw misuse("tx needs a function");
}

/* Run fn(tx) on a driver handle that is already inside a transaction.
   The result is wrapped, because the driver would wait for the parts of a bare list. */
async function runInside(ctx, handle, line, fn) {
  let open = true;
  let nested = null;

  const during = (job) => line.push(async () => {
    if (!open) throw misuse("a tx was used after it had ended");
    try {
      return await job();
    } catch (err) {
      throw translate(err);
    }
  });
  const read = (job) => during(() => job(handle));
  const write = (job) => during(() => handle.savepoint(job));

  /* A nested tx is a savepoint that stays open while fn runs. Only its opening stands in the
     line; the statements inside it stand in the same line one by one. */
  const nestedTx = async (inner) => {
    mustBeFunction(inner);
    if (nested) throw misuse("one nested tx at a time: wait for the first one before starting another");
    let work;
    const opening = during(() => new Promise((opened, failed) => {
      work = handle.savepoint((deeper) => {
        opened();
        return runInside(ctx, deeper, line, inner);
      });
      work.catch(failed);
    }));
    nested = opening.then(() => work);
    try {
      return (await nested).value;
    } catch (err) {
      throw translate(err);
    } finally {
      nested = null;
    }
  };

  const lock = async (key) => {
    named(key, "a lock key");
    await write((q) => takeLock(ctx, q, "lock", key));
  };

  const settle = async () => {
    if (nested) await nested.catch(() => {});
    await line.empty();
  };

  try {
    const value = await fn(methods(ctx, read, write, nestedTx, lock));
    await settle(); // whatever fn started and did not wait for belongs to this transaction too
    return { value };
  } catch (err) {
    open = false;
    await settle();
    throw err;
  } finally {
    open = false;
  }
}

/* sql: a postgres.js instance. shopId: the one shop this store can see.
   now: the clock, in epoch milliseconds. */
export function makeStore(sql, shopId, { now } = {}) {
  if (typeof sql !== "function" || typeof sql.begin !== "function") throw misuse("makeStore needs a postgres.js instance");
  named(shopId, "the shop id");
  const ctx = { shopId, now: now || Date.now };

  const begin = async (job) => {
    for (let again = 0; ; again++) {
      try {
        const result = await sql.begin(async (handle) => {
          const params = new Params();
          await run(handle, "select set_config('core.shop_id', " + params.add("text", shopId, "the shop id") + ", true)", params);
          return { job: await job(handle) };
        });
        return result.job;
      } catch (thrown) {
        const err = translate(thrown);
        const collided = Boolean(err) && (err.pg === SERIALIZATION_FAILURE || err.pg === DEADLOCK);
        if (!collided || again === RUN_AGAIN) throw err;
      }
    }
  };

  const tx = async (fn) => {
    mustBeFunction(fn);
    return (await begin((handle) => runInside(ctx, handle, new Line(), fn))).value;
  };
  const lock = async () => {
    throw misuse("lock works only inside a tx: outside one it would be let go at once");
  };
  return methods(ctx, begin, begin, tx, lock);
}
