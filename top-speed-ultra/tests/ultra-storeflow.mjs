// Isolate the real React shop and wallet. No payment provider or renderer.
import {build} from 'esbuild';
import {globSync,readFileSync} from 'node:fs';
import {venueBrowser} from './venue-browser.mjs';
import assert from 'node:assert/strict';
// The isolated browser bundle runs without Vite. Feed the real print SVGs
// through the same path parser as its eager import.meta.glob.
const files=globSync('src/game/house/art/*/*.svg');
assert.equal(files.length,80);
const prints=Object.fromEntries(files.map(file=>[file,readFileSync(file,'utf8')]));
const {outputFiles}=await build({bundle:true,write:false,outdir:'unused',jsx:'automatic',
  define:{'import.meta':'{"env":{}}','process.env.NODE_ENV':'"production"'},
  loader:{'.webp':'dataurl'},stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {ART,artMap} from './src/ui/house/art';
    import {Rewards} from './src/ultra/Rewards';
    import {wallet,startWallet,recordAge,adFree} from './src/ultra/wallet';
    import {registerUltra} from './src/ultra/bridge';
    Object.assign(ART,artMap(${JSON.stringify(prints)}));
    Date.now=()=>Date.parse('2026-12-16T18:30:00Z');
    registerUltra('wardrobe');registerUltra('garage');startWallet();
    Object.assign(window,{wallet,adFree,recordAge});
    createRoot(document.getElementById('app')).render(<Rewards game={{carId:'rossini-gt',previewFinish(){},closeReveal(){},profile:{p:{vehicles:[]}}}}/>);
  `}});
const browser=await venueBrowser();
try{
  for(const [age,region] of [[24,'US'],[16,'US'],[24,'BE']]){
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
        // The car now has its own fifth percentage outside the four tier columns.
        assert.match(await pg.locator('[data-tempesta-chance]').textContent(),/3% on the next case/);
        assert.match(await pg.locator('[data-tempesta-counter]').textContent(),/Counter 0 \/ 4 · guaranteed by case 4/);
        const intact=await pg.locator('.ur-odds [data-rank] strong').evaluateAll(items=>items.length===4&&items.every(item=>{
          const r=document.createRange();r.selectNodeContents(item);
          return r.getClientRects().length===1&&item.getBoundingClientRect().right<=item.parentElement.getBoundingClientRect().right+1;
        }));
        assert.ok(intact,'Each percentage fits its rank column at '+width);
      }
      const oddsText=await pg.locator('.ur-odds').textContent();
      assert.match(oddsText,/Tempesta 3%/);
      assert.match(oddsText,/Studio Steel prints · 60%/);
      assert.match(oddsText,/Studio Blue prints · 30%/);
      assert.match(oddsText,/Studio Violet prints · 9%/);
      assert.match(oddsText,/Studio Gold prints · 1%/);
      assert.match(oddsText,/Aurora 0\.5%/);
      for(const [id,n,price] of [['steel',24,150],['blue',24,300],['violet',16,675],['gold',8,1500]]){
        await pg.locator('[data-look=studio_'+id+']').click();
        await pg.waitForSelector('.ur-print-set');
        assert.equal(await pg.locator('.ur-print-set li').count(),n);
        const art=pg.locator('.ur-print-set img');
        assert.equal(await art.count(),n);
        assert.ok(await art.evaluateAll(async imgs=>{
          await Promise.all(imgs.map(img=>img.decode()));
          return imgs.every(img=>img.naturalWidth>0&&img.naturalHeight>0);
        }),'Every print in '+id+' decodes');
        const cost=await pg.getByRole('button',{name:/Get directly/}).textContent();
        assert.ok(cost.includes(price.toLocaleString('en-US')+' gems') && cost.includes('$'+(price/100).toFixed(2)),cost);
        await pg.locator('[data-ultra-back]').click();
        await pg.waitForSelector('.ur-odds');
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
    if(age<18||region==='BE'){
      await pg.waitForSelector('text=Case purchases require');
      assert.equal(await pg.locator('[data-confirm]').count(),0);
      assert.equal((await read()).revision,0);await pg.close();continue;
    }
    await confirm();assert.equal((await read()).gems,500);
    await click('Cases');await click('Review open · Free');
    assert.equal(await pg.locator('.ur-odds>div').count(),4);await confirm();
    const first=await read();assert.equal(first.cases.length,0);assert.ok(first.reveal.item);
    assert.ok(first.reveal.print&&first.owned.includes(first.reveal.print));
    assert.match(await pg.locator('.ur-reveal').textContent(),/Also received Studio (Steel|Blue|Violet|Gold) prints/);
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
