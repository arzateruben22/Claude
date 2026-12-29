// Real React rewards panel on public web and iPhone build flags. Local fixtures only.
import {build} from 'esbuild';
import {venueBrowser} from './venue-browser.mjs';
import assert from 'node:assert/strict';
import {HALO_FLAG} from './each-epic.mjs';
import {readFileSync} from 'node:fs';

const browser=await venueBrowser();
try {
  for(const native of [false,true]){
    const {outputFiles}=await build({bundle:true,write:false,outdir:'unused',jsx:'automatic',
      loader:{'.webp':'dataurl','.glb':'dataurl'},define:{'import.meta.env':JSON.stringify({VITE_PUBLIC_BUILD:String(!native)}),
        __IOS_APP__:String(native),...HALO_FLAG,'process.env.NODE_ENV':'"production"'},
      stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
        import {createRoot} from 'react-dom/client';
        import {ProfileMedal,Rewards} from './src/ultra/Rewards';
        import {wallet,startWallet,recordAge,submit,reloadWallet} from './src/ultra/wallet';
        import {fresh,PASS,SEASON_START,ITEMS} from './src/ultra/rules';
        import {LOCAL_ULTRA} from './src/ultra/bridge';
        import {carFinish} from './src/ultra/finish';
        import {setAuthority} from './src/ultra/authority';
        Date.now=()=>SEASON_START+86400000;
        const s=fresh(Date.now()), medal=PASS[1].free;
        s.owned.push(medal.id,'midnight_chrome');s.equipped.award=medal.id;s.equipped.paint='midnight_chrome';
        localStorage.setItem(LOCAL_ULTRA,JSON.stringify(s));
        localStorage.setItem('tsu.progress',JSON.stringify({miles:128,points:990}));
        startWallet();recordAge(1990,1,'US');
        Object.assign(window,{wallet,submit,reloadWallet,carFinish,medal,setAuthority});
        createRoot(document.getElementById('app')).render(<><ProfileMedal/><Rewards game={{carId:'rossini-gt',bodyOn:()=>'',profile:{p:{vehicles:[]}},previewFinish(){},closeReveal(){}}}/></>);
      `}});
    const p=await browser.newPage({viewport:{width:375,height:812}});
    p.setDefaultTimeout(120000);
    await p.route('https://local.invalid/**',r=>r.fulfill({contentType:'text/html',body:'<div id="app"></div>'}));
    await p.goto('https://local.invalid/');
    await p.addStyleTag({content:outputFiles.find(f=>f.path.endsWith('.css')).text});
    await p.addScriptTag({content:outputFiles.find(f=>f.path.endsWith('.js')).text});
    await p.waitForFunction(()=>window.wallet().gems===250);
    await p.evaluate(()=>window.reloadWallet());
    const actual=await p.evaluate(async()=>{
      const s=window.wallet(), id=window.medal.id;
      const stock=window.carFinish(undefined,false), chosen=window.carFinish('coastal_plate_frame',false);
      return {gems:s.gems,claims:s.history.length,stock:stock.key,own:window.carFinish().paint.id,
        chosen:chosen.tag,other:!!chosen.paint,id,save:JSON.parse(localStorage.getItem('tsu.progress'))};
    });
    assert.deepEqual(actual.save,{miles:128,points:990});
    assert.equal(actual.gems,250);assert.equal(actual.claims,3);
    assert.equal(actual.own,'midnight_chrome');assert.equal(actual.chosen,'coastal');assert.ok(!actual.other);
    assert.equal(actual.stock,'//0/0/0');
    assert.equal(await p.locator('[data-pass-badge]').getAttribute('data-pass-badge'),actual.id);
    assert.match(readFileSync('src/game/Game.ts','utf8'),/const trim = carFinish\(preview, own \? OWN_STAGE_SLOTS : false\)/);
    for(const tab of ['Wallet','Pass','Cases']){
      await p.locator('.ur nav button').filter({hasText:tab}).evaluate(b=>b.click());
      await p.waitForFunction(tab=>document.querySelector('.ur nav [aria-current=page]')?.textContent===tab,tab);
      // (nothing is sold here, so nothing is said about it: owner, 2026-12-28)
      assert.doesNotMatch(await p.locator('.ur').innerText(),/coming soon|gem packs?|starter pack|premium|\$|test (mode|pack)|paid cases/i);
      if(tab==='Wallet'){
        assert.equal(await p.locator('.ur-wallet-hero h2 b').textContent(),'250');
        assert.match(await p.locator('.ur').innerText(),/Gems are earned by playing/);
        assert.equal(await p.locator('.ur-sizes,.ur-deal,.ur-shop-title').count(),0);
        for(const width of [375,1440]){
          await p.setViewportSize({width,height:812});
          assert.ok(await p.locator('.ur-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
          assert.ok(await p.locator('.ur button,.ur summary').evaluateAll(els=>els.every(el=>{
            const r=el.getBoundingClientRect();return r.width>=44&&r.height>=44;
          })));
        }
        await p.setViewportSize({width:375,height:812});
        await p.getByRole('button',{name:'Transaction history'}).click();
        assert.ok(await p.locator('.ur-history').evaluate(node=>node.open));
        await p.locator('.ur-earn').click();
        await p.waitForSelector('.ur-goal');
        await p.locator('.ur nav button').filter({hasText:'Wallet'}).click();
      }
      assert.equal(await p.locator('[data-offer],.ur form,.ur [data-confirm]').count(),0);
    }
    await p.locator('[data-look=coastal_plate_frame]').first().evaluate(b=>b.click());
    await p.getByRole('button',{name:/Get directly/}).evaluate(b=>b.click());
    await p.locator('[data-confirm]').evaluate(b=>b.click());
    await p.waitForFunction(()=>window.wallet().owned.includes('coastal_plate_frame'));
    if(native){
      // With the sandbox cloud wallet active the app shows its Apple sandbox checkout, so a device can reach StoreKit's
      // sandbox sheet; signing back to the device wallet closes it again (review 2026-12-16).
      await p.evaluate(()=>window.setAuthority({account:'test',policy:()=>({}),read:async()=>window.wallet(),price:async()=>null,submit:async()=>window.wallet()}));
      await p.locator('.ur nav button').filter({hasText:'Wallet'}).evaluate(b=>b.click());
      await p.waitForFunction(()=>document.querySelectorAll('[data-offer]').length>0);
      await p.evaluate(()=>window.setAuthority(null));
      await p.waitForFunction(()=>document.querySelectorAll('[data-offer]').length===0);
    }
    console.log('PASS',native?'iPhone flags':'public web','accurate previews, pass badge, one-time 250 gems, no word of a shop, spend earned gems');
    await p.close();
  }
}finally{await browser.close()}
