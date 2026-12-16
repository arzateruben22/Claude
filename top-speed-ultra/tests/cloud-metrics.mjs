// npm install --prefix tests/out/r8-db @electric-sql/pglite
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from './out/r8-db/node_modules/@electric-sql/pglite/dist/index.js';
const db=new PGlite();
try{
  const q=sql=>db.query(sql).then(result=>result.rows);
  const schema=readFileSync('server/supabase/migrations/0004_ultra_metrics.sql','utf8');
  await db.exec(readFileSync('server/supabase/tests/stub-supabase.sql','utf8'));
  await db.exec(schema);await db.exec(schema);
  const actor='11111111-1111-1111-1111-111111111111';
  await db.exec("set role authenticated; set request.jwt.claims = '"+JSON.stringify({sub:actor})+"'");
  await assert.rejects(q('select * from ultra_days'));
  await assert.rejects(q('select * from ultra_retention'));
  await assert.rejects(q("select ultra_metric('review','my@email.example')"));
  for(const stage of ['view','review','complete','complete'])await q("select ultra_metric('"+stage+"','starter')");
  await db.exec('reset role');
  assert.equal((await q('select * from ultra_days')).length,4);
  assert.equal((await q('select * from ultra_funnel')).length,3);
  assert.ok((await q('select * from ultra_retention')).every(r=>r.returned===null));
  await q("insert into ultra_days select user_id,day-d,'active','' from ultra_days cross join (values(30),(29),(23)) as days(d) where stage='active'");
  assert.deepEqual((await q('select * from ultra_retention order by day_number')).map(r=>[r.day_number,Number(r.returned)]),[[1,1],[7,1],[30,1]]);
  console.log('PASS analytics RLS, payload limits, deduplication, immature cohorts, D1/D7/D30 and store funnel');
}finally{await db.close();}
