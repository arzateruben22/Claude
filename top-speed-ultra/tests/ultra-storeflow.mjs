// Isolate the real React shop and wallet. No payment provider or renderer.
import {build} from 'esbuild';
import {venueBrowser} from './venue-browser.mjs';
import assert from 'node:assert/strict';
import {promises} from './cases-wording.mjs';
import {HALO_FLAG,nowRe} from './each-epic.mjs';
const {outputFiles}=await build({bundle:true,write:false,outdir:'unused',jsx:'automatic',
  // (the demo checkout, as npm run build:test has it: a player's page sells none of this)
  define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"','__OUR_TESTS__':'true','__SAYS_TEST__':'true',...HALO_FLAG},
  loader:{'.webp':'dataurl','.glb':'dataurl'},stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {Rewards} from './src/ultra/Rewards';
    import {wallet,startWallet,recordAge,adFree} from './src/ultra/wallet';
    import {registerUltra} from './src/ultra/bridge';
    Date.now=()=>Date.parse('2026-12-16T18:30:00Z');
    registerUltra('wardrobe');registerUltra('garage');startWallet();
    Object.assign(window,{wallet,adFree,recordAge});
    createRoot(document.getElementById('app')).render(<Rewards game={{carId:'rossini-gt',bodyOn:()=>'',previewFinish(){},closeReveal(){},profile:{p:{vehicles:[]}}}}/>);
  `}});
const browser=await venueBrowser();
try{
  for(const [age,region] of [[24,'US'],[16,'US'],[12,'US'],[24,'BE']]){
    const pg=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'});
    pg.setDefaultTimeout(45000);
    await pg.route('https://store.invalid/**',r=>r.fulfill({contentType:'text/html',body:'<div id="app"></div>'}));
    await pg.goto('https://store.invalid/');
    await pg.evaluate(()=>localStorage.setItem('ocu.store.session',JSON.stringify({test:true,userId:'local-smoke',email:'',since:Date.now()})));
    await pg.addStyleTag({content:outputFiles.find(f=>f.path.endsWith('.css')).text});
    await pg.addScriptTag({content:outputFiles.find(f=>f.path.endsWith('.js')).text});
    const click=text=>pg.getByRole('button',{name:text,exact:true}).click();
    const review=id=>pg.locator('[data-offer='+id+']').click();
    const confirm=async()=>{
      const revision=await pg.evaluate(()=>window.wallet().revision);
      await pg.locator('[data-confirm]').click();
      await pg.waitForFunction(rev=>window.wallet().revision>rev,revision);
    };
    const read=()=>pg.evaluate(()=>window.wallet());
    if(region==='US'&&age===24){
      await click('Cases');
      const labels=await pg.locator('.ur-odds .oc-rank').allTextContents();
      assert.deepEqual(labels,['Common','Rare','Epic','Ultra']);
      await pg.waitForFunction(()=>[...document.querySelectorAll('.oc-rank img')].every(n=>n.naturalWidth>0));
      assert.equal(await pg.locator('.ur-scroll').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
      for(const width of [1440,375]){
        await pg.setViewportSize({width,height:812});
        assert.match(await pg.locator('[data-tempesta-chance]').textContent(),nowRe(/^1\.8% on the next case$/));
        assert.match(await pg.locator('[data-tempesta-never]').textContent(),/^GuaranteeNone/i);
        assert.match(await pg.locator('[data-no-guarantee]').textContent(),/Every case rolls the same 60 \/ 30 \/ 9 \/ 1 %, and no number of cases is sure to bring any item/);
        assert.equal(await pg.locator('[data-tempesta-counter],.ur-pips,[data-guarantee],[data-old-cases]').count(),0);
        assert.deepEqual(promises(await pg.locator('.ur').innerText()),[]);
        assert.ok(await pg.locator('[data-tempesta-chance] em').evaluate(el=>{
          const range=document.createRange();range.selectNodeContents(el);
          const box=el.getBoundingClientRect(), parent=el.closest('.ur-tempesta').getBoundingClientRect();
          return range.getClientRects().length===1&&box.left>=parent.left&&box.right<=parent.right;
        }),'Tempesta percentage must fit on one line at '+width);
        assert.equal(await pg.locator('[data-look^="studio_"]').count(),0);
        const intact=await pg.locator('.ur-odds strong').evaluateAll(items=>items.length===4&&items.every(item=>{
          const r=document.createRange();r.selectNodeContents(item);
          return r.getClientRects().length===1&&item.getBoundingClientRect().right<=item.parentElement.getBoundingClientRect().right+1;
        }));
        assert.ok(intact,'Each percentage fits its rank column at '+width);
      }
      const list=pg.locator('.ur-scroll');
      const tile=pg.locator('[data-look=aurora_shift_set]');
      await tile.evaluate(n=>n.scrollIntoView({block:'center'}));
      const offset=await list.evaluate(n=>n.scrollTop);
      assert.ok(offset>60);
      await tile.click();
      await pg.waitForSelector('.ur-kicker');
      assert.equal(await pg.locator('.ur-kicker .oc-rank').textContent(),'Ultra');
      await pg.locator('[data-ultra-back]').click();
      await pg.waitForSelector('.ur-odds');
      assert.ok(Math.abs(await list.evaluate(n=>n.scrollTop)-offset)<=2);
      await click('Pass');await click('Cases');
      assert.ok(Math.abs(await list.evaluate(n=>n.scrollTop)-offset)<=2);
      await pg.locator('.ur nav [aria-current]').press('ArrowRight');
      await pg.waitForSelector('.ur-level');
      assert.equal(await pg.locator('.ur nav [aria-current]').innerText().then(s=>s.toLowerCase()),'pass');
    }
    await click('Wallet');await review('starter');
    assert.equal(await pg.locator('.ur-odds>div').count(),4);
    await pg.fill('[name=month]','1');await pg.fill('[name=year]',String(new Date().getFullYear()-age));
    await pg.selectOption('[name=country]',region);await click('Continue');
    // (13+ since 2026-12-21, "13+ for paid cases"; until then 18+, and a 16-year-old was refused here)
    if(age<13||region==='BE'){
      await pg.waitForSelector('text=Case purchases require');
      assert.equal(await pg.locator('[data-confirm]').count(),0);
      assert.equal((await read()).revision,0);await pg.close();continue;
    }
    if(age<18){
      // 13 to 17: nothing can be bought until a parent's or guardian's yes is ticked
      const yes=pg.getByLabel('My parent or guardian agrees to this purchase.');
      await yes.waitFor();
      assert.equal(await yes.isChecked(),false);
      assert.equal(await pg.locator('[data-confirm]').isDisabled(),true);
      assert.equal((await read()).revision,0);
      await yes.check();
      await confirm();assert.equal((await read()).gems,500);await pg.close();continue;
    }
    await confirm();assert.equal((await read()).gems,500);
    await click('Cases');await click('Review open · Free');
    assert.equal(await pg.locator('.ur-odds>div').count(),4);await confirm();
    const first=await read();assert.equal(first.cases.length,0);assert.ok(first.reveal.item);assert.ok(!first.reveal.print);
    await click('Continue');await pg.getByRole('button',{name:/^1 case ·/}).click();
    assert.equal(await pg.locator('.ur-odds>div').count(),4);await confirm();
    assert.equal((await read()).gems,350);
    await click('Wallet');await review('gem_pack_100');await confirm();
    assert.equal((await read()).gems,460);
    await review('club');assert.ok(await pg.locator('[data-confirm]').isDisabled());
    await pg.locator('[type=checkbox]').check();await confirm();
    assert.equal((await read()).gems,500);assert.ok(await pg.evaluate(()=>window.adFree()));
    await click('Cancel test renewal');await confirm();
    assert.ok(!(await read()).clubRenew);assert.ok((await read()).owned.includes('club_12'));
    await click('Pass');await review('ultra_pass_california_nights');await confirm();
    assert.ok((await read()).seasons['2026-12-14'].premium);
    await click('Projects');await pg.locator('[data-look=midnight_chrome]').first().click();
    await click('Pin project');await pg.waitForSelector('text=Milestones assigned.');
    await pg.getByRole('button',{name:/Finish ·/}).click();await confirm();await click('Equip');
    await pg.waitForFunction(()=>window.wallet().equipped.paint==='midnight_chrome');
    assert.equal((await read()).gems,0);
    await pg.close();
  }
  console.log('PASS rank order, scroll restoration, keyboard navigation, starter, odds × 3, reveal, pack bonus, Club and cancellation, Pass, projects, equip, US minor and Belgium gates');
}finally{await browser.close();}
