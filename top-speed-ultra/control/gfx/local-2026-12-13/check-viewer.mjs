import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const page=await b.newPage({viewport:{width:375,height:812}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('tests/out/local/Anaheim-graphics-review.html').href);
  for(const width of [375,1440]){
    await page.setViewportSize({width,height:width===375 ?812:810});
    const tests=await page.evaluate(async()=>{
      const count=document.querySelector('select').options.length;
      const tests=[];
      for(const mode of ['retro','ultra']){
        document.getElementById(mode).click();
        for(let i=0; i<count;i++){
          const select=document.querySelector('select');
          select.value=''+i;select.dispatchEvent(new Event('change'));
          await Promise.all([...document.images].map(x=>x.decode()));
          const pair=document.getElementById('pair'), old=document.getElementById('old'),fresh=document.getElementById('fresh');
          const widthOk=document.documentElement.scrollWidth<=innerWidth, style=window.getComputedStyle(pair);
          if(!widthOk||old.naturalWidth!==fresh.naturalWidth||old.naturalHeight!==fresh.naturalHeight||pair.clientWidth<100||pair.clientHeight<100)
            throw Error('bad size '+mode+' '+i);
          for(const key of ['before','after','split']) document.getElementById(key).click();
          if(style.getPropertyValue('--reveal').trim()!=='50%')throw Error('slider');
          tests.push(i);
        }
      }
      return tests.length;
    });
    assert.equal(tests,34);await page.locator('#scene').selectOption('0');
    await page.locator('#prev').click();assert.equal(await page.locator('#scene').inputValue(),'16');
    await page.locator('#next').click();await page.locator('#handle').focus();await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#handle').inputValue(),'49');
    await page.screenshot({path:'tests/out/local/viewer-'+width+'.png',fullPage:true});
    console.log('PASS',width,tests,'pairs, controls, dimensions and keyboard');
  }
  assert.deepEqual(errors,[]);
}finally{await b.close();}
