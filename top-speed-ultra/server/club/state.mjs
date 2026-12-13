// Single-host private room. All mutations are synchronous and the multi-row
// safety actions commit together. Accounts are issuer-scoped opaque hashes.
// Never store bearer credentials, room invites, names or position history.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

const DAY = 86400000;

export function openState(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA secure_delete = ON;
    PRAGMA busy_timeout = 2500;
    CREATE TABLE IF NOT EXISTS admissions (
      nonce TEXT PRIMARY KEY, account TEXT NOT NULL, seen INTEGER NOT NULL, until INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS admissions_seen ON admissions(account,seen);
    CREATE TABLE IF NOT EXISTS revocations (
      account TEXT PRIMARY KEY, through INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS contacts (
      actor TEXT NOT NULL, peer TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('request','block')),
      PRIMARY KEY(actor,peer), CHECK(actor <> peer)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY, reporter TEXT NOT NULL, subject TEXT NOT NULL, why TEXT NOT NULL,
      at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', reviewed INTEGER,
      evidence TEXT NOT NULL, CHECK(reporter <> subject)
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS open_cases ON cases(reporter,subject,why) WHERE status='open';
    CREATE INDEX IF NOT EXISTS cases_subject ON cases(subject,at);
    CREATE TABLE IF NOT EXISTS bests (
      account TEXT NOT NULL, course TEXT NOT NULL, ticks INTEGER NOT NULL CHECK(ticks BETWEEN 1800 AND 14400),
      PRIMARY KEY(account,course)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS restrictions (
      subject TEXT PRIMARY KEY, mutedUntil INTEGER NOT NULL DEFAULT 0, suspended INTEGER NOT NULL DEFAULT 0
    ) STRICT;
  `);
  const statements = new Map();
  function sql(query) {
    if (!statements.has(query)) statements.set(query,db.prepare(query));
    return statements.get(query);
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  let nextPrune = 0;
  return {
    close:()=>db.close(),
    prune(now) {
      if (now < nextPrune) return;
      transaction(()=>{
        sql('DELETE FROM admissions WHERE until<=?').run(now);
        // A signed grant is valid for at most five minutes.
        sql('DELETE FROM revocations WHERE through<=?').run(now-300000);
        sql("UPDATE cases SET evidence='[]' WHERE at<=? AND evidence<>'[]'").run(now-90*DAY);
        sql('DELETE FROM cases WHERE at<=?').run(now-365*DAY);
        sql('DELETE FROM restrictions WHERE suspended=0 AND mutedUntil<=?').run(now);
      });
      nextPrune = now + 60000;
    },
    revoke(account,now) {
      sql(`INSERT INTO revocations(account,through) VALUES(?,?)
        ON CONFLICT(account) DO UPDATE SET through=max(through,excluded.through)`).run(account,now);
    },
    consume({subject,nonce,issued,until}, now) {
      const row = sql(`INSERT INTO admissions(nonce,account,seen,until)
        SELECT ?,?,?,? WHERE (SELECT count(*) FROM admissions WHERE account=? AND seen>?)<6
        AND NOT EXISTS (SELECT 1 FROM revocations WHERE account=? AND through>=?)
        ON CONFLICT(nonce) DO NOTHING`).run(nonce,subject,now,Math.max(until,now+60000),subject,now-60000,subject,issued);
      return row.changes === 1;
    },
    finish(account,course,ticks) {
      sql(`INSERT INTO bests(account,course,ticks) VALUES(?,?,?)
        ON CONFLICT(account,course) DO UPDATE SET ticks=excluded.ticks WHERE excluded.ticks<bests.ticks`)
        .run(account,course,ticks);
    },
    best(account,course) {
      const row = sql('SELECT ticks FROM bests WHERE account=? AND course=?').get(account,course);
      return row ? Math.round(row.ticks*1000/120) : undefined;
    },
    blocked(a,b) {
      return !!sql("SELECT 1 FROM contacts WHERE kind='block' AND ((actor=? AND peer=?) OR (actor=? AND peer=?))").get(a,b,b,a);
    },
    requested(a,b) {
      return !!sql("SELECT 1 FROM contacts WHERE kind='request' AND actor=? AND peer=?").get(a,b);
    },
    contact(action,a,b) {
      transaction(()=>{
        if (action !== 'request') {
          sql("DELETE FROM contacts WHERE kind='request' AND ((actor=? AND peer=?) OR (actor=? AND peer=?))").run(a,b,b,a);
        }
        if (action === 'block' || (action === 'request' && !this.blocked(a,b)))
          sql('INSERT OR IGNORE INTO contacts VALUES(?,?,?)').run(a,b,action);
      });
    },
    suspended:id=>!!sql('SELECT suspended FROM restrictions WHERE subject=?').get(id)?.suspended,
    muted:(id,t)=>sql('SELECT mutedUntil FROM restrictions WHERE subject=?').get(id)?.mutedUntil > t,
    report(by,subject,why,now,evidence) {
      transaction(()=>{
        const result = sql(`INSERT INTO cases(id,reporter,subject,why,at,evidence)
            VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING`).run(randomUUID(),by,subject,why,now,JSON.stringify(evidence));
        if (!result.changes) return;
        const {count} = sql(`SELECT count(DISTINCT reporter) AS count FROM cases
            WHERE subject=? AND at>? AND status='open'`).get(subject,now-DAY);
        if (count >= 3) sql(`INSERT INTO restrictions(subject,mutedUntil) VALUES(?,?)
          ON CONFLICT(subject) DO UPDATE SET mutedUntil=excluded.mutedUntil`).run(subject,now+DAY);
      });
    },
    reports() {
      return new Map(sql('SELECT * FROM cases ORDER BY at,id').all().map(({id,reporter,evidence,...c})=>
        [id,{...c, by:reporter, evidence:JSON.parse(evidence)}]));
    },
    review(id,decision,now) {
      if (!['dismiss','suspend'].includes(decision)) return;
      return transaction(()=>{
        const row = sql("UPDATE cases SET status=?,reviewed=? WHERE id=? AND status='open' RETURNING subject")
          .get(decision === 'suspend' ? 'suspended' : 'dismissed',now,id);
        if (!row) return;
        if (decision === 'suspend') sql(`INSERT INTO restrictions(subject,suspended) VALUES(?,1)
          ON CONFLICT(subject) DO UPDATE SET suspended=1`).run(row.subject);
        return row.subject;
      });
    },
  };
}
