/* The business core: storage on the device, for a demo (API.md section 7).

   The same interface as server/store-pg.mjs, so the operations can not tell
   which one they run on. test/store-contract.mjs checks both.

     CoreStoreLocal.open(shopId, { memory, storage, now }) -> store
     CoreStoreLocal.files(shopId) -> { put, url, remove }     photos, in IndexedDB
     CoreStoreLocal.mail() -> { send }                        never sends

   How it works

   - The rows live in memory, in one Map per table. A stored row is never
     changed in place: a write puts a new row there. That is what makes undo,
     and the text kept per row for saving, simple and safe.
   - One JSON document per shop, "core:<shop id>:v2", is written when the
     outermost transaction commits.
   - Transactions wait for each other, so two operations started at once in the
     page behave as they would on the server. A write outside a transaction is
     a transaction of its own.
   - A read outside a transaction never waits. While a transaction is running
     it sees the rows as they were before it, like a second connection to
     Postgres would.
   - Never await a write on `store` inside store.tx(fn): it waits for the
     transaction, and the transaction waits for it. Use the `tx` that fn gets.
   - Two tabs: the document is read again before each transaction and each read,
     and once more just before it is written. That is not enough by itself: a
     browser may show one tab what the other wrote a few milliseconds late, and
     then the later document is missing the other tab's work. So the document
     says how many saves of each tab are in it. A tab that finds its own last
     saves missing lays the rows it changed back over the document and saves it
     again. When both tabs changed the same row, one of the two versions stays. */
(function (root) {
  "use strict";

  const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
  const COMMON = ["id", "shop_id", "created_at", "updated_at"];
  const FORMAT = 2;

  const NOTICE = {
    memory: "This device is not keeping changes. They will be gone when the page is closed.",
    full: "This device is out of space. New changes will be gone when the page is closed.",
    unreadable: "What was saved on this device could not be read, so it starts again."
  };

  /* ---------- errors ---------- */

  /* A mistake in the code that calls the store. Never one of the codes a customer is shown. */
  function misuse(message) {
    const err = new Error("store: " + message);
    err.code = "misuse";
    return err;
  }

  function conflict(table, field) {
    const err = new Error("store: " + table + "." + field + " is already taken.");
    err.code = "conflict";
    err.field = field;
    return err;
  }

  function slotTaken() {
    const err = new Error("store: that time is taken.");
    err.code = "slot_taken";
    return err;
  }

  function soldOut(items) {
    const err = new Error("store: not enough left.");
    err.code = "sold_out";
    err.items = items;
    return err;
  }

  /* ---------- tables and values ---------- */

  const schemas = new Map();

  /* What tables.js says about a table, worked out once. */
  function schemaOf(table) {
    const known = schemas.get(table);
    if (known) return known;
    const all = root.CoreTables.tables;
    if (typeof table !== "string" || !Object.prototype.hasOwnProperty.call(all, table)) {
      throw misuse("no table called " + String(table));
    }
    const def = all[table];
    const types = new Map(Object.entries(root.CoreTables.fields(table)));
    const schema = {
      name: table,
      prefix: def.prefix,
      append: def.append === true,
      types,
      fields: Array.from(types.keys()),
      jsonFields: Array.from(types.keys()).filter((field) => types.get(field) === "json"),
      defaults: def.defaults || {},
      unique: def.unique || []
    };
    schemas.set(table, schema);
    return schema;
  }

  function typeOf(schema, field) {
    const type = schema.types.get(field);
    if (!type) throw misuse(schema.name + " has no field called " + String(field));
    return type;
  }

  const NULL_BYTE = String.fromCharCode(0);
  const INT_LIMIT = 2 ** 31; // the int column of Postgres
  const FIRST_MS = -62135596800000; // the start of the year 1
  const LAST_MS = 253402300799999; // the end of the year 9999

  /* True for a day that exists: 2027-02-29 does not. */
  function isDay(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001") return false;
    const at = new Date(value + "T00:00:00Z");
    return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
  }

  /* Postgres refuses a wrong type, so the device does too: a demo should find the same mistakes. */
  function fits(type, value) {
    switch (type) {
      case "text": return typeof value === "string" && !value.includes(NULL_BYTE);
      case "int": return Number.isInteger(value) && value >= -INT_LIMIT && value < INT_LIMIT;
      case "time": return Number.isInteger(value) && value >= FIRST_MS && value <= LAST_MS;
      case "num": return typeof value === "number" && Number.isFinite(value);
      case "bool": return typeof value === "boolean";
      case "date": return isDay(value);
      case "json": return typeof value === "object" && value !== null;
      default: return false;
    }
  }

  /* A deep copy of plain data. The key __proto__ is dropped: assigning it would not make a field. */
  function copyJson(value) {
    if (value === null || typeof value !== "object") return value;
    if (Array.isArray(value)) return value.map(copyJson);
    const out = {};
    for (const key of Object.keys(value)) {
      if (key !== "__proto__") out[key] = copyJson(value[key]);
    }
    return out;
  }

  function hasNullByte(value) {
    if (typeof value === "string") return value.includes(NULL_BYTE);
    if (value === null || typeof value !== "object") return false;
    return Object.keys(value).some((key) => key.includes(NULL_BYTE) || hasNullByte(value[key]));
  }

  /* Through JSON text and back: what is kept is exactly what the document can hold. */
  function plainJson(value, label) {
    let text;
    try {
      text = JSON.stringify(value);
    } catch (_) {
      throw misuse(label + " can not be written as JSON");
    }
    const plain = text === undefined ? null : copyJson(JSON.parse(text));
    if (hasNullByte(plain)) throw misuse(label + " has a null byte in it");
    return plain;
  }

  function checked(schema, field, value) {
    const type = typeOf(schema, field);
    const label = schema.name + "." + field;
    const clean = type === "json" ? plainJson(value, label) : value;
    if (!fits(type, clean)) throw misuse(label + " should be " + type);
    return clean;
  }

  function defaultOf(schema, field) {
    const value = schema.defaults[field];
    return value === undefined ? null : copyJson(value);
  }

  /* The row a caller gets: its own copy. */
  function copyRow(schema, row) {
    const out = Object.assign({}, row);
    for (const field of schema.jsonFields) out[field] = copyJson(out[field]);
    return out;
  }

  /* 20 characters of 32 kinds: 100 random bits. */
  function newId(prefix) {
    const bytes = new Uint8Array(20);
    root.crypto.getRandomValues(bytes);
    let out = prefix + "_";
    for (const byte of bytes) out += LETTERS[byte % 32];
    return out;
  }

  /* Text in code point order, as Postgres sorts it with COLLATE "C". JavaScript compares
     16-bit units, which puts characters beyond U+FFFF before the last few below it. */
  function compareText(a, b) {
    const shorter = Math.min(a.length, b.length);
    for (let i = 0; i < shorter; i += 1) {
      const x = a.charCodeAt(i);
      const y = b.charCodeAt(i);
      if (x !== y) return raised(x) - raised(y);
    }
    return a.length - b.length;
  }

  function raised(unit) {
    if (unit >= 0xe000) return unit - 0x800;
    return unit >= 0xd800 ? unit + 0x2000 : unit;
  }

  function compare(a, b) {
    return typeof a === "string" ? compareText(a, b) : Number(a) - Number(b);
  }

  /* ---------- filters ---------- */

  /* A value a filter or a guard may compare with. A json field can only be asked whether it is null. */
  function comparable(schema, field, value) {
    const type = typeOf(schema, field);
    if (value === null) return value;
    if (type === "json") throw misuse(schema.name + "." + field + " is json: it can only be compared with null");
    if (!fits(type, value)) throw misuse("a filter on " + schema.name + "." + field + " should be " + type);
    return value;
  }

  const RANGES = {
    gte: (order) => order >= 0,
    gt: (order) => order > 0,
    lte: (order) => order <= 0,
    lt: (order) => order < 0
  };

  function operatorTest(schema, field, name, given) {
    if (name === "in") {
      if (!Array.isArray(given)) throw misuse("in needs a list, on " + schema.name + "." + field);
      if (typeOf(schema, field) === "json") throw misuse(schema.name + "." + field + " is json: it can only be compared with null");
      const list = new Set(given.map((value) => comparable(schema, field, value)));
      return (value) => list.has(value);
    }
    if (name === "has") {
      if (typeOf(schema, field) !== "text") throw misuse("has is for text, and " + schema.name + "." + field + " is not");
      if (typeof given !== "string" || given.length < 2) throw misuse("has needs 2 characters or more");
      const wanted = given.toLowerCase();
      return (value) => value !== null && value.toLowerCase().includes(wanted);
    }
    if (name === "ne") {
      const other = comparable(schema, field, given);
      return (value) => value !== other;
    }
    if (Object.prototype.hasOwnProperty.call(RANGES, name)) {
      if (typeOf(schema, field) === "json") throw misuse(name + " can not be used on json");
      const limit = comparable(schema, field, given);
      if (limit === null) return () => false;
      return (value) => value !== null && RANGES[name](compare(value, limit));
    }
    throw misuse("no filter called " + name);
  }

  /* { field: value | { operator: value } } -> [{ field, test, equals }]. equals: the exact text wanted, for the index. */
  function readWhere(schema, where) {
    if (where === undefined || where === null) return [];
    if (typeof where !== "object" || Array.isArray(where)) throw misuse("a filter must be an object");
    const tests = [];
    for (const field of Object.keys(where)) {
      const given = where[field];
      typeOf(schema, field);
      if (given !== null && typeof given === "object") {
        const names = Object.keys(given);
        if (Array.isArray(given) || names.length === 0) throw misuse("a list in a filter is written { in: [...] }, on " + schema.name + "." + field);
        for (const name of names) tests.push({ field, test: operatorTest(schema, field, name, given[name]) });
      } else {
        const wanted = comparable(schema, field, given);
        tests.push({ field, test: (value) => value === wanted, equals: typeof wanted === "string" ? wanted : undefined });
      }
    }
    return tests;
  }

  function matches(row, tests) {
    for (const item of tests) {
      if (!item.test(row[item.field])) return false;
    }
    return true;
  }

  /* The order field first, null last whichever way it points, then oldest first, then id. */
  function sorter(schema, order) {
    let field = null;
    let way = 1;
    if (order !== undefined && order !== null) {
      if (typeof order !== "string") throw misuse("order must be a field name");
      way = order[0] === "-" ? -1 : 1;
      field = way === -1 ? order.slice(1) : order;
      if (typeOf(schema, field) === "json") throw misuse("can not sort by a json field");
    }
    return (a, b) => {
      if (field !== null && a[field] !== b[field]) {
        if (a[field] === null) return 1;
        if (b[field] === null) return -1;
        const by = compare(a[field], b[field]);
        if (by !== 0) return by * way;
      }
      return a.created_at - b.created_at || compareText(a.id, b.id);
    };
  }

  function readOptions(opts) {
    const options = opts || {};
    for (const name of Object.keys(options)) {
      if (name !== "order" && name !== "limit") throw misuse("find has no option called " + name);
    }
    const limit = options.limit;
    if (limit !== undefined && limit !== null && !(Number.isSafeInteger(limit) && limit >= 0)) throw misuse("limit must be a whole number");
    return { order: options.order, limit: limit === undefined || limit === null ? Infinity : limit };
  }

  /* ---------- the rows in memory ---------- */

  /* One table: its rows by id, and for a text field that was ever searched by value,
     the ids that have each value. An index is made the first time it is needed. */
  function makeTable() {
    return { rows: new Map(), indexes: new Map(), text: null };
  }

  function addToIndex(index, value, id) {
    if (typeof value !== "string") return;
    const ids = index.get(value);
    if (ids) ids.add(id);
    else index.set(value, new Set([id]));
  }

  function dropFromIndex(index, value, id) {
    const ids = index.get(value);
    if (!ids) return;
    ids.delete(id);
    if (ids.size === 0) index.delete(value);
  }

  function indexOf(table, field) {
    let index = table.indexes.get(field);
    if (!index) {
      index = new Map();
      for (const row of table.rows.values()) addToIndex(index, row[field], row.id);
      table.indexes.set(field, index);
    }
    return index;
  }

  /* The only place a row is put in, replaced or (row = null) taken away. */
  function putRow(table, id, row) {
    const old = table.rows.get(id) || null;
    for (const [field, index] of table.indexes) {
      const before = old ? old[field] : null;
      const after = row ? row[field] : null;
      if (before === after) continue;
      dropFromIndex(index, before, id);
      addToIndex(index, after, id);
    }
    if (row) table.rows.set(id, row);
    else table.rows.delete(id);
    table.text = null;
    return old;
  }

  /* Rows that have this value in this text field. */
  function rowsWith(table, field, value) {
    if (field === "id") {
      const row = table.rows.get(value);
      return row ? [row] : [];
    }
    const ids = indexOf(table, field).get(value);
    return ids ? Array.from(ids, (id) => table.rows.get(id)) : [];
  }

  /* ---------- the document ---------- */

  const rowTexts = new WeakMap();

  /* A character beyond Latin 1, like a curly quote, is written as its number. One of them in the text would make a
     browser keep two bytes for every letter of the document, and take twice as long to save it. JSON.parse reads it back. */
  const WIDE = /[\u0100-\uffff]/g;

  function narrow(text) {
    return text.replace(WIDE, (letter) => "\\u" + letter.charCodeAt(0).toString(16).padStart(4, "0"));
  }

  /* Null fields and the shop are left out: reading puts them back. It saves a third of the space. */
  function rowText(schema, row) {
    let text = rowTexts.get(row);
    if (text === undefined) {
      const slim = {};
      for (const field of schema.fields) {
        if (row[field] !== null && field !== "shop_id") slim[field] = row[field];
      }
      text = narrow(JSON.stringify(slim));
      rowTexts.set(row, text);
    }
    return text;
  }

  function tableText(schema, table) {
    if (table.text === null) {
      // Added up and not joined: then the letters are copied once, when the document is saved, and not three times.
      let text = "";
      for (const row of table.rows.values()) text += (text === "" ? "" : ",") + rowText(schema, row);
      table.text = "[" + text + "]";
    }
    return table.text;
  }

  /* A row out of the document. A field that is new in tables.js gets its default, one that
     is gone is dropped, and one with the wrong kind of value is treated as missing. */
  function readRow(schema, shopId, given) {
    if (!given || typeof given !== "object" || typeof given.id !== "string" || given.id === "") return null;
    const row = {};
    for (const field of schema.fields) {
      const value = given[field];
      row[field] = fits(schema.types.get(field), value) ? value : defaultOf(schema, field);
    }
    row.shop_id = shopId;
    if (row.created_at === null) row.created_at = 0;
    if (row.updated_at === null) row.updated_at = row.created_at;
    return row;
  }

  function emptyTables() {
    const tables = new Map();
    for (const name of root.CoreTables.names) tables.set(name, makeTable());
    return tables;
  }

  /* The saves of each tab that are in a document: { tab: count }. Only the latest tabs are kept. */
  const TABS_KEPT = 60;

  function readTabs(given) {
    const tabs = new Map();
    if (given && typeof given === "object") {
      for (const name of Object.keys(given)) {
        if (Number.isSafeInteger(given[name])) tabs.set(name, given[name]);
      }
    }
    return tabs;
  }

  /* Text -> { born, tabs, startedAt, savedAt, tables }, or null when it is not a document of this shop. */
  function readDocument(shopId, text) {
    let doc;
    try {
      doc = JSON.parse(text);
    } catch (_) {
      return null;
    }
    if (!doc || typeof doc !== "object" || doc.v !== FORMAT || doc.shop !== shopId) return null;
    if (!doc.tables || typeof doc.tables !== "object") return null;
    const tables = emptyTables();
    for (const [name, table] of tables) {
      const rows = Array.isArray(doc.tables[name]) ? doc.tables[name] : [];
      for (const given of rows) {
        const row = readRow(schemaOf(name), shopId, given);
        if (row) table.rows.set(row.id, row);
      }
    }
    return {
      born: typeof doc.born === "string" ? doc.born : null,
      tabs: readTabs(doc.tabs),
      startedAt: Number.isSafeInteger(doc.startedAt) ? doc.startedAt : null,
      savedAt: Number.isSafeInteger(doc.savedAt) ? doc.savedAt : null,
      tables
    };
  }

  /* localStorage, when it is there and can be read. Only touching it throws in a sandboxed page. */
  function deviceStorage() {
    try {
      const storage = root.localStorage;
      if (!storage || typeof storage.getItem !== "function") return null;
      storage.getItem("core:probe");
      return storage;
    } catch (_) {
      return null;
    }
  }

  /* ---------- a store ---------- */

  function open(shopId, options) {
    if (typeof shopId !== "string" || shopId === "") throw misuse("open needs the shop id");
    const opts = options || {};
    const now = opts.now || Date.now;
    const storage = opts.memory ? null : (opts.storage || deviceStorage());
    const key = "core:" + shopId + ":v" + FORMAT;

    let tables = emptyTables();
    let seen = null;          // the document as this store last read or wrote it
    let startedAt = null;
    let savedAt = null;
    let notice = storage ? null : NOTICE.memory;
    let unsaved = false;      // the last write did not reach the device
    const me = newId("tab");
    let born = null;          // made when an empty shop is first saved: tells a document that was started again from this one
    let tabs = new Map();     // how many saves of each tab are in the rows held here
    let saves = 0;            // how many times this tab has saved
    const mine = new Map();   // table -> Map(id -> { row or null, save }): what this tab changed, until another tab's document has it
    let log = [];             // [table, id, the row before]: how to undo the running transaction
    let running = false;
    let tail = Promise.resolve();
    const listeners = new Set();

    /* ---------- telling the page ---------- */

    /* After the caller's own turn, so a listener never runs in the middle of an operation. */
    function tell(names, elsewhere) {
      if (listeners.size === 0) return;
      const change = { tables: names, elsewhere, notice };
      root.queueMicrotask(() => {
        for (const fn of Array.from(listeners)) {
          try {
            fn(change);
          } catch (err) {
            if (root.console) root.console.error(err);
          }
        }
      });
    }

    /* ---------- reading and writing the document ---------- */

    function useDocument(doc) {
      tables = doc.tables;
      born = doc.born;
      tabs = doc.tabs;
      startedAt = doc.startedAt;
      savedAt = doc.savedAt;
    }

    function startEmpty() {
      useDocument({ tables: emptyTables(), born: null, tabs: new Map(), startedAt: null, savedAt: null });
      mine.clear();
    }

    /* Lay the rows that a document of another tab lacks over it. True when there were any. */
    function layMineOver(included) {
      let missing = false;
      for (const [name, rows] of mine) {
        for (const [id, change] of rows) {
          if (change.save <= included) {
            rows.delete(id);
          } else {
            putRow(tables.get(name), id, change.row);
            missing = true;
          }
        }
      }
      return missing;
    }

    /* Another tab wrote, or emptied, the document. True when something of this tab was missing from it. */
    function takeOver(text) {
      seen = text;
      const doc = text === null ? null : readDocument(shopId, text);
      // Damaged while this page was open: what is in memory is good, and the next write puts it back.
      if (text !== null && !doc) return false;
      const before = tables;
      let missing = false;
      if (doc === null) {
        startEmpty();
      } else {
        // Emptied and started again elsewhere: nothing from before belongs in it.
        if (born !== null && doc.born !== born) mine.clear();
        useDocument(doc);
        missing = layMineOver(doc.tabs.get(me) || 0);
      }
      const changed = root.CoreTables.names.filter((name) => {
        const schema = schemaOf(name);
        return tableText(schema, before.get(name)) !== tableText(schema, tables.get(name));
      });
      if (changed.length) tell(changed, true);
      return missing;
    }

    function readStorage() {
      const text = storage.getItem(key);
      return typeof text === "string" ? text : null;
    }

    /* Read what other tabs did. True when the document has to be written again. */
    function readAgain() {
      if (!storage) return false;
      let text;
      try {
        text = readStorage();
      } catch (_) {
        return false; // it stopped working: carry on with what is in memory
      }
      return text !== seen && takeOver(text);
    }

    function sync() {
      if (readAgain()) write();
    }

    function documentText(at) {
      let all = "";
      for (const [name, table] of tables) {
        if (table.rows.size) all += (all === "" ? "" : ",") + JSON.stringify(name) + ":" + tableText(schemaOf(name), table);
      }
      const head = JSON.stringify({ v: FORMAT, shop: shopId, born, tabs: Object.fromEntries(tabs), startedAt, savedAt: at });
      return head.slice(0, -1) + ",\"tables\":{" + all + "}}";
    }

    function write() {
      const at = now();
      if (startedAt === null) startedAt = at;
      if (born === null) born = newId("doc");
      tabs.delete(me);
      tabs.set(me, saves); // last in the list: the ones that saved longest ago drop off first
      tabs = new Map(Array.from(tabs).slice(-TABS_KEPT));
      const text = documentText(at);
      try {
        storage.setItem(key, text);
        seen = text;
        savedAt = at;
        unsaved = false;
        notice = null;
      } catch (_) {
        if (seen === null) born = null; // never on the device: a document from another tab is not a restart
        unsaved = true;
        notice = NOTICE.full;
      }
    }

    /* After a commit: the rows it changed, noted under the number of this save, then the document. */
    function save(changes) {
      if (!storage) return;
      saves += 1;
      for (const [name, id] of changes) {
        if (!mine.has(name)) mine.set(name, new Map());
        mine.get(name).set(id, { row: tables.get(name).rows.get(id) || null, save: saves });
      }
      readAgain();
      write();
    }

    function firstRead() {
      if (!storage) return;
      let text = null;
      try {
        text = readStorage();
      } catch (_) {
        unsaved = true;
        notice = NOTICE.memory;
        return;
      }
      if (text === null) return;
      const doc = readDocument(shopId, text);
      seen = text;
      if (doc) {
        useDocument(doc);
        return;
      }
      write();
      if (!unsaved) notice = NOTICE.unreadable;
    }

    /* ---------- changing rows, with a way back ---------- */

    function put(name, id, row) {
      log.push([name, id, putRow(tables.get(name), id, row)]);
    }

    function undoTo(mark) {
      while (log.length > mark) {
        const [name, id, before] = log.pop();
        putRow(tables.get(name), id, before);
      }
    }

    /* Several writes that stand or fall together. */
    function allOrNothing(fn) {
      const mark = log.length;
      try {
        return fn();
      } catch (err) {
        undoTo(mark);
        throw err;
      }
    }

    function commit() {
      if (log.length === 0) return;
      const changes = log;
      log = [];
      save(changes);
      tell(Array.from(new Set(changes.map((change) => change[0]))), false);
    }

    /* ---------- the operations, on the rows as they are now ---------- */

    function checkUnique(schema, row) {
      const table = tables.get(schema.name);
      for (const list of schema.unique) {
        if (list.some((field) => row[field] === null)) continue;
        const clash = rowsWith(table, list[0], row[list[0]]).some((other) => {
          return other.id !== row.id && list.every((field) => other[field] === row[field]);
        });
        if (clash) throw conflict(schema.name, list[list.length - 1]);
      }
    }

    /* A whole row from what the caller gave: checked, defaults filled in, stamped. */
    function buildRow(schema, given) {
      if (!given || typeof given !== "object" || Array.isArray(given)) throw misuse("insert needs a row");
      const at = now();
      const row = {};
      for (const field of Object.keys(given)) typeOf(schema, field);
      for (const field of schema.fields) {
        const value = given[field];
        const missing = value === undefined || value === null || field === "shop_id" || field === "updated_at";
        row[field] = missing ? defaultOf(schema, field) : checked(schema, field, value);
      }
      if (row.id === null && schema.prefix) row.id = newId(schema.prefix);
      if (row.id === null || row.id === "") throw misuse(schema.name + " needs an id");
      row.shop_id = shopId;
      if (row.created_at === null) row.created_at = at;
      row.updated_at = at;
      return row;
    }

    function insert(name, given) {
      const schema = schemaOf(name);
      const row = buildRow(schema, given);
      if (tables.get(name).rows.has(row.id)) throw conflict(name, "id");
      checkUnique(schema, row);
      put(name, row.id, row);
      if (storage) rowText(schema, row); // now, and not for all rows at once when they are saved: a demo is filled with thousands
      return copyRow(schema, row);
    }

    function refuseOnAppendOnly(schema, what) {
      if (schema.append) throw misuse(schema.name + " only grows: " + what + " is not allowed");
    }

    function rowById(name, id) {
      return (typeof id === "string" && tables.get(name).rows.get(id)) || null;
    }

    function guardHolds(schema, row, guard) {
      return Object.keys(guard).every((field) => {
        const wanted = Array.isArray(guard[field]) ? guard[field] : [guard[field]];
        return wanted.includes(row[field]);
      });
    }

    function checkGuard(schema, guard) {
      if (typeof guard !== "object" || Array.isArray(guard)) throw misuse("a guard must be an object");
      for (const field of Object.keys(guard)) {
        const wanted = Array.isArray(guard[field]) ? guard[field] : [guard[field]];
        typeOf(schema, field);
        for (const value of wanted) comparable(schema, field, value);
      }
    }

    function change(schema, row, patch) {
      const next = Object.assign({}, row, patch, { updated_at: now() });
      put(schema.name, row.id, next);
      return next;
    }

    function update(name, id, patch, guard) {
      const schema = schemaOf(name);
      refuseOnAppendOnly(schema, "update");
      if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw misuse("update needs a patch");
      if (guard !== undefined && guard !== null) checkGuard(schema, guard);
      const clean = {};
      for (const field of Object.keys(patch)) {
        typeOf(schema, field);
        if (COMMON.includes(field) || patch[field] === undefined) continue;
        clean[field] = patch[field] === null ? defaultOf(schema, field) : checked(schema, field, patch[field]);
      }
      const row = rowById(name, id);
      if (!row || (guard && !guardHolds(schema, row, guard))) return null;
      checkUnique(schema, Object.assign({}, row, clean));
      return copyRow(schema, change(schema, row, clean));
    }

    function bump(name, id, field, delta, limits) {
      const schema = schemaOf(name);
      refuseOnAppendOnly(schema, "bump");
      if (typeOf(schema, field) !== "int") throw misuse(name + "." + field + " is not a whole-number field");
      if (!Number.isSafeInteger(delta)) throw misuse("bump needs a whole number");
      const min = limits ? limits.min : undefined;
      if (min !== undefined && min !== null && !Number.isSafeInteger(min)) throw misuse("min must be a whole number");
      const row = rowById(name, id);
      if (!row) return null;
      const value = (row[field] || 0) + delta;
      if (!fits("int", value)) throw misuse(name + "." + field + " would be too large");
      if (typeof min === "number" && value < min) return null;
      return copyRow(schema, change(schema, row, { [field]: value }));
    }

    function remove(name, id) {
      refuseOnAppendOnly(schemaOf(name), "remove");
      if (rowById(name, id)) put(name, id, null);
    }

    /* Units already taken at any moment of this stretch, as a plain sum. */
    function unitsTaken(row) {
      let units = 0;
      for (const other of rowsWith(tables.get("reservations"), "resource_id", row.resource_id)) {
        if (other.active && other.start_at < row.end_at && row.start_at < other.end_at) units += other.units;
      }
      return units;
    }

    function reserve(rows) {
      if (!Array.isArray(rows)) throw misuse("reserve needs a list of rows");
      const schema = schemaOf("reservations");
      return allOrNothing(() => rows.map((given) => {
        const row = buildRow(schema, given);
        row.exclusive = row.capacity === 1;
        if (!row.resource_id || row.start_at === null || row.end_at === null || row.start_at >= row.end_at) {
          throw misuse("a reservation needs a resource, a start and a later end");
        }
        if (row.units < 1 || row.capacity < 1) throw misuse("units and capacity start at 1");
        if (rowById("reservations", row.id)) throw conflict("reservations", "id");
        if (row.active && unitsTaken(row) + row.units > row.capacity) throw slotTaken();
        put("reservations", row.id, row);
        if (storage) rowText(schema, row);
        return copyRow(schema, row);
      }));
    }

    function release(bookingId) {
      // A block has no booking. Nothing given must never read as "every row without a booking".
      if (typeof bookingId !== "string" || bookingId === "") return;
      const schema = schemaOf("reservations");
      for (const row of rowsWith(tables.get("reservations"), "booking_id", bookingId)) {
        if (row.active) change(schema, row, { active: false });
      }
    }

    /* Lines for the same item add up. */
    function perItem(lines) {
      if (!Array.isArray(lines)) throw misuse("stock needs a list of lines");
      const totals = new Map();
      for (const line of lines) {
        if (!line || typeof line.id !== "string" || line.id === "") throw misuse("a stock line needs an id");
        if (!Number.isSafeInteger(line.qty) || line.qty < 1) throw misuse("a stock line needs a whole quantity above zero");
        totals.set(line.id, (totals.get(line.id) || 0) + line.qty);
      }
      return totals;
    }

    function takeStock(lines) {
      const totals = perItem(lines);
      const short = [];
      for (const [id, qty] of totals) {
        const row = rowById("stock", id);
        if (!row) continue;
        const left = row.sold_out ? 0 : row.left;
        if (left !== null && left < qty) short.push({ id, left });
      }
      if (short.length) throw soldOut(short);
      moveStock(totals, -1);
    }

    function giveStock(lines) {
      moveStock(perItem(lines), 1);
    }

    function moveStock(totals, way) {
      const schema = schemaOf("stock");
      for (const [id, qty] of totals) {
        const row = rowById("stock", id);
        if (row && row.left !== null) change(schema, row, { left: row.left + way * qty });
      }
    }

    function next(name) {
      if (typeof name !== "string" || name === "") throw misuse("a counter needs a name");
      const row = rowById("counters", name);
      if (row) return change(schemaOf("counters"), row, { value: row.value + 1 }).value;
      return insert("counters", { id: name, value: 1 }).value;
    }

    function hit(name, windowSeconds, max) {
      if (typeof name !== "string" || name === "") throw misuse("a limit needs a key");
      if (!fits("int", windowSeconds) || windowSeconds < 1) throw misuse("the window must be a whole number of seconds");
      if (!fits("int", max) || max < 0) throw misuse("the maximum must be a whole number from 0 up");
      if (max === 0) return false;
      const at = now();
      const row = rowById("rate", name);
      if (!row) {
        insert("rate", { id: name, window_start: at, count: 1 });
        return true;
      }
      const over = row.window_start === null || at >= row.window_start + windowSeconds * 1000;
      if (over) change(schemaOf("rate"), row, { window_start: at, count: 1 });
      else if (row.count >= max) return false;
      else change(schemaOf("rate"), row, { count: row.count + 1 });
      return true;
    }

    /* ---------- reading ---------- */

    /* The text equality with the fewest rows behind it, or every row. */
    function candidates(table, tests) {
      let best = null;
      for (const item of tests) {
        if (item.equals === undefined) continue;
        const rows = rowsWith(table, item.field, item.equals);
        if (best === null || rows.length < best.length) best = rows;
      }
      return best || table.rows.values();
    }

    function select(name, where, given, rowsOf) {
      const schema = schemaOf(name);
      const tests = readWhere(schema, where);
      const settings = readOptions(given);
      const order = sorter(schema, settings.order);
      const rows = [];
      for (const row of rowsOf(tests)) {
        if (matches(row, tests)) rows.push(row);
      }
      rows.sort(order);
      if (rows.length > settings.limit) rows.length = settings.limit;
      return rows.map((row) => copyRow(schema, row));
    }

    function find(name, where, given) {
      return select(name, where, given, (tests) => candidates(tables.get(name), tests));
    }

    function get(name, id) {
      const schema = schemaOf(name);
      const row = rowById(name, id);
      return row ? copyRow(schema, row) : null;
    }

    /* The rows of a table as they were before the running transaction touched them. */
    function rowsBefore(name) {
      const rows = new Map(tables.get(name).rows);
      for (let i = log.length - 1; i >= 0; i -= 1) {
        const [table, id, before] = log[i];
        if (table !== name) continue;
        if (before) rows.set(id, before);
        else rows.delete(id);
      }
      return rows;
    }

    function committedFind(name, where, given) {
      if (!running) sync();
      if (log.length === 0) return find(name, where, given);
      return select(name, where, given, () => rowsBefore(name).values());
    }

    function committedGet(name, id) {
      if (!running) sync();
      if (log.length === 0) return get(name, id);
      const row = rowsBefore(schemaOf(name).name).get(id);
      return row ? copyRow(schemaOf(name), row) : null;
    }

    /* ---------- transactions ---------- */

    const WRITES = { insert, update, bump, remove, reserve, release, takeStock, giveStock, next, hit };
    const READS = { get, find };

    function needFunction(fn) {
      if (typeof fn !== "function") throw misuse("tx needs a function");
    }

    /* The interface fn gets. It stops working when fn is done, so a forgotten await
       shows up as an error and not as a write that no transaction covers. */
    function makeTx(parentIsOpen) {
      const state = { open: true, nested: false };
      const isOpen = () => state.open && parentIsOpen();
      const ready = () => {
        if (!isOpen()) throw misuse("this transaction is over");
      };
      const tx = {};
      for (const [name, fn] of Object.entries(Object.assign({}, WRITES, READS))) {
        tx[name] = async (...args) => {
          ready();
          return fn(...args);
        };
      }
      // One transaction runs at a time here, so whoever is inside one already holds every lock.
      tx.lock = async (name) => {
        ready();
        if (typeof name !== "string" || name === "") throw misuse("lock needs a key");
      };
      tx.tx = async (fn) => {
        ready();
        needFunction(fn);
        if (state.nested) throw misuse("a nested transaction is already open here. Use the tx it was given");
        state.nested = true;
        const mark = log.length;
        const inner = makeTx(isOpen);
        try {
          return await fn(inner.tx);
        } catch (err) {
          if (isOpen()) undoTo(mark);
          throw err;
        } finally {
          inner.close();
          state.nested = false;
        }
      };
      return { tx, close: () => { state.open = false; } };
    }

    /* One at a time. The next starts whether this one worked or not. */
    function queue(job) {
      const result = tail.then(job);
      tail = result.then(() => undefined, () => undefined);
      return result;
    }

    async function transaction(fn) {
      sync();
      log = [];
      running = true;
      const outer = makeTx(() => true);
      try {
        const out = await fn(outer.tx);
        outer.close();
        commit();
        return out;
      } catch (err) {
        outer.close();
        undoTo(0);
        throw err;
      } finally {
        running = false;
      }
    }

    /* Everything back to an empty shop, on the device too. */
    function wipe() {
      const names = Array.from(tables).filter((entry) => entry[1].rows.size > 0).map((entry) => entry[0]);
      startEmpty();
      if (storage) {
        try {
          storage.removeItem(key);
          seen = null;
          unsaved = false;
          notice = null;
        } catch (_) {
          unsaved = true;
          notice = NOTICE.full;
        }
      }
      tell(names, false);
    }

    const store = {
      tx: async (fn) => {
        needFunction(fn);
        return queue(() => transaction(fn));
      },
      get: async (name, id) => committedGet(name, id),
      find: async (name, where, given) => committedFind(name, where, given),
      lock: async () => {
        throw misuse("lock only works inside tx");
      },
      onChange: (fn) => {
        needFunction(fn);
        listeners.add(fn);
        return () => { listeners.delete(fn); };
      },
      reset: () => queue(async () => wipe()),
      info: () => ({ memory: !storage || unsaved, savedAt, startedAt, notice }),
      close: () => {
        listeners.clear();
        if (typeof root.removeEventListener === "function") root.removeEventListener("storage", onStorage);
      }
    };
    for (const [name, fn] of Object.entries(WRITES)) {
      store[name] = (...args) => queue(() => transaction(async () => fn(...args)));
    }

    /* The browser tells the other tabs of a write. During a transaction it can wait: commit() looks again. */
    function onStorage(event) {
      if (running || (event.key !== null && event.key !== key)) return;
      sync();
    }

    firstRead();
    if (storage && typeof root.addEventListener === "function") root.addEventListener("storage", onStorage);
    return store;
  }

  /* ---------- photos ---------- */

  const MAX_BYTES = 5 * 1024 * 1024;
  const PATH_SHAPE = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+){0,3}\.(jpg|jpeg|png|webp)$/;

  function refused(message) {
    const err = new Error(message);
    err.code = "bad_request";
    return err;
  }

  /* What a file is, by how it begins. The name and the type it came with prove nothing. */
  function photoType(bytes) {
    const starts = (marks, from) => marks.every((mark, i) => bytes[from + i] === mark);
    if (starts([0xff, 0xd8, 0xff], 0)) return "image/jpeg";
    if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)) return "image/png";
    if (starts([0x52, 0x49, 0x46, 0x46], 0) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
    return null;
  }

  function toBytes(given) {
    if (given instanceof ArrayBuffer) return new Uint8Array(given.slice(0));
    if (ArrayBuffer.isView(given)) return new Uint8Array(given.buffer, given.byteOffset, given.byteLength).slice();
    throw refused("There is no photo in this request.");
  }

  function asPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("blocked"));
    });
  }

  /* IndexedDB behind three small calls. Rejects when the browser will not open it. */
  async function photoDatabase(factory) {
    const request = factory.open("core-files", 1);
    request.onupgradeneeded = () => { request.result.createObjectStore("files"); };
    const db = await asPromise(request);
    const run = (mode, fn) => new Promise((resolve, reject) => {
      const tx = db.transaction("files", mode);
      const inner = fn(tx.objectStore("files"));
      tx.oncomplete = () => resolve(inner.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return {
      put: (name, record) => run("readwrite", (files) => files.put(record, name)),
      get: (name) => run("readonly", (files) => files.get(name)),
      remove: (name) => run("readwrite", (files) => files.delete(name)),
      keys: () => run("readonly", (files) => files.getAllKeys())
    };
  }

  function files(shopId, options) {
    if (typeof shopId !== "string" || shopId === "") throw misuse("files needs the shop id");
    const opts = options || {};
    const prefix = shopId + "/";
    const held = new Map(); // photos the browser would not keep, for as long as the page is open
    const urls = new Map();
    let opening = null;

    function factory() {
      if (opts.memory) return null;
      if (opts.indexedDB) return opts.indexedDB;
      try {
        return root.indexedDB || null;
      } catch (_) {
        return null;
      }
    }

    function database() {
      if (!opening) {
        const source = factory();
        opening = source ? Promise.resolve().then(() => photoDatabase(source)).catch(() => null) : Promise.resolve(null);
      }
      return opening;
    }

    function dropUrl(path) {
      if (urls.has(path)) root.URL.revokeObjectURL(urls.get(path));
      urls.delete(path);
    }

    function checkPath(path) {
      if (typeof path !== "string" || !PATH_SHAPE.test(path)) throw misuse("not a photo path: " + String(path));
    }

    async function read(path) {
      if (held.has(path)) return held.get(path);
      const db = await database();
      if (!db) return null;
      try {
        return (await db.get(prefix + path)) || null;
      } catch (_) {
        return null;
      }
    }

    async function put(path, given, type) {
      checkPath(path);
      const bytes = toBytes(given);
      const actual = photoType(bytes);
      if (!actual) throw refused("Photos can be JPEG, PNG or WebP.");
      if (type && type !== actual) throw refused("This file is not the kind of photo it says it is.");
      if (bytes.length > MAX_BYTES) throw refused("This photo is larger than 5 MB. Choose a smaller one.");
      const record = { type: actual, bytes: bytes.buffer };
      const db = await database();
      let kept = false;
      if (db) {
        try {
          await db.put(prefix + path, record);
          kept = true;
        } catch (_) {
          // The device is full. The photo still shows until the page is closed.
        }
      }
      if (kept) held.delete(path);
      else held.set(path, record);
      dropUrl(path);
      return { path };
    }

    /* The address works for as long as the page is open, well past the five minutes the contract asks for. */
    async function url(path) {
      checkPath(path);
      const record = await read(path);
      if (!record) return null;
      if (!urls.has(path)) urls.set(path, root.URL.createObjectURL(new root.Blob([record.bytes], { type: record.type })));
      return urls.get(path);
    }

    async function remove(path) {
      checkPath(path);
      held.delete(path);
      dropUrl(path);
      const db = await database();
      if (db) await db.remove(prefix + path);
    }

    /* Every photo of this shop, for a demo that starts again. */
    async function reset() {
      for (const path of Array.from(urls.keys())) dropUrl(path);
      held.clear();
      const db = await database();
      if (!db) return;
      for (const name of await db.keys()) {
        if (String(name).startsWith(prefix)) await db.remove(name);
      }
    }

    return { put, url, remove, reset };
  }

  /* ---------- messages ---------- */

  /* A demo sends nothing. The message stays in the list, marked with the reason. */
  function mail() {
    return { send: async () => ({ ok: false, held: "demo" }) };
  }

  root.CoreStoreLocal = { open, files, mail };
})(typeof globalThis !== "undefined" ? globalThis : this);
