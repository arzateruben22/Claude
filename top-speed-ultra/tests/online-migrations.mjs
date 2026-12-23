// Uses npm test's local PGlite installation. No service, extension or network.
import {PGlite} from './out/r8-db/node_modules/@electric-sql/pglite/dist/index.js';
import {readdirSync,readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('approved rooms schema coexists with accounts and needs no Realtime schema', async()=>{
  const db=new PGlite();
  try {
    const dir=new URL('../server/supabase/migrations/',import.meta.url);
    const migrations=readdirSync(dir).filter(f=>/^0.*\.sql$/.test(f)).sort();
    assert.ok(migrations.includes('0011_rooms.sql'));
    assert.ok(!migrations.includes('0008_drive_test.sql'));
    assert.equal(new Set(migrations.map(f=>f.slice(0,4))).size,migrations.length);
    await db.exec(readFileSync(new URL('../tests/stub-supabase.sql',dir),'utf8'));
    for (const name of migrations){
      const sql=readFileSync(new URL(name,dir),'utf8');
      await db.exec(sql);
      await db.exec(sql);
    }
    const tables=['room_blocks','room_bans','room_reports','invite_uses','room_testers'];
    for(const table of tables) {
      const r=await db.query("select relrowsecurity from pg_class where oid=$1::regclass",['public.'+table]);
      assert.equal(r.rows[0].relrowsecurity,true);
    }
    for(const role of ['anon','authenticated']){
      await db.exec('set role '+role);
      for(const table of tables) {
        await assert.rejects(db.query('select * from public.'+table),/permission denied/);
        await assert.rejects(db.query('insert into public.'+table+' default values'),/permission denied/);
      }
      await assert.rejects(db.query('select public.rooms_prune()'),/permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    const a='11111111-1111-1111-1111-111111111111', b='22222222-2222-2222-2222-222222222222';
    await db.query('insert into public.room_blocks(blocker,blocked) values ($1,$2)',[a,b]);
    assert.equal((await db.query('select * from public.room_blocks')).rows.length,1);
    assert.deepEqual((await db.query('select user_id from public.room_testers')).rows,[]);
    await db.exec('reset role');
    await db.query('insert into public.room_testers(user_id) values ($1)',[a]);
    await db.query('delete from auth.users where id=$1',[a]);
    assert.equal((await db.query('select * from public.room_blocks')).rows.length,0);
    assert.equal((await db.query('select * from public.room_testers')).rows.length,0);
    console.log(migrations.length,'migrations × 2, 5 RLS tables, 22 permission denials, delete cascaded');
  } finally {await db.close();}
});
