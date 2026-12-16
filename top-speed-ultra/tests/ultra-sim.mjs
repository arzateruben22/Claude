// Reproducible CPU test. Random seeds never enter the production draw path.
import assert from 'node:assert/strict';
import {
  POOL, TIERS, BONUSES, SEASON_START, SEASON, GOALS, fresh, item, transact, weights, tierAt, misses
} from '../src/ultra/rules.ts';

const count=100_000;
const cases=24;
const keys=TIERS.map(t=>POOL[t]);
const selected=item('aurora_shift_set');
const cost=selected.credits;
const thresholds=[8,16,23,24];
const fixed=n=>Number(n.toFixed(4));
const pct=(n,d)=>fixed(100*n/d);
function exactFirstUltra(){
  let survival=1,mean=0;
  const reached={},pmf=[0];
  for(let c=1;c<=cases;c++){
    mean+=survival;
    pmf.push(survival*weights(0,c-1)[3]/10000);
    survival-=pmf[c];
    if(thresholds.includes(c))reached[c]=1-survival;
  }
  assert.ok(Math.abs(mean-17.721949)<0.00001);
  assert.equal(survival,0);
  const bothBy24=pmf.reduce((sum,p,i)=>sum+p*pmf.slice(0,25-i).reduce((n,v)=>n+v,0),0);
  assert.ok(Math.abs(bothBy24-.0954)<.0001);
  return {mean,reached,bothBy24,meanBoth:mean*2};
}
const exact=exactFirstUltra();
console.log('Exact first Ultra',exact);

function seeded(seed) {
  return n=>{
    seed^=seed<<13;
    seed^=seed>>>17;
    seed^=seed<<5;
    return Math.floor((seed>>>0)/4294967296*n);
  };
}
function benchmark(initial,pool=keys){
  // Independent rarity sequence and item choice. The initial inventory can
  // change conditional item counts but must never change tier statistics.
  const roll=seeded(0x817f2b31),pick=seeded(0x194c20df);
  let saturated=0,credits=0,bonuses=0,totalFirst=0,latest=0,booked=0,archive=0;
  const firstBy=Object.fromEntries(thresholds.map(n=>[n,0]));
  const hist={base:[0,0,0,0],boosted:[0,0,0,0],epic:[0,0,0,0],both:[0,0,0,0],ultra:[0,0,0,0]};
  const at=Array(cases+1).fill(0), earned=Array(cases+1).fill(0);
  for(let account=0;account<count;account++){
    const unowned=pool.map(ids=>ids.slice(Math.floor(initial*ids.length)));
    let epic=0,ultra=0,balance=0,first=0;
    let exactAt=initial===1?0:-1;
    let archiveAt=-1;
    for(let c=1;c<=cases;c++){
      const bp=weights(epic,ultra);
      const tier=tierAt(bp,roll(10_000));
      const i=TIERS.indexOf(tier);
      const bucket=ultra===23?'ultra':epic===7?(ultra>=12?'both':'epic'):ultra>=12?'boosted':'base';
      hist[bucket][i]++;
      const remaining=unowned[i];
      if(remaining.length){
        const idx=pick(remaining.length);
        if(remaining[idx]===selected.id && exactAt<0)exactAt=c;
        remaining[idx]=remaining[remaining.length-1];
        remaining.pop();
      }else{
        balance+=BONUSES[tier];
        bonuses++;
        if(exactAt<0 && balance>=cost)exactAt=c;
        if(archiveAt<0 && balance>=cost)archiveAt=c;
      }
      if(tier==='ultra' && !first)first=c;
      ({epicMisses:epic,ultraMisses:ultra}=misses(tier,epic,ultra));
    }
    if(!first)throw new Error('Ultra guarantee missed');
    for(const n of thresholds)if(first<=n)firstBy[n]++;
    if(unowned.every(list=>!list.length))saturated++;
    if(exactAt>=0){booked++;at[exactAt]++;}
    if(archiveAt>=0){archive++;earned[archiveAt]++;}
    credits+=balance;
    latest=Math.max(latest,first);
    totalFirst+=first;
  }
  const median=counts=>{
    let n=0;
    for(const [i,c] of counts.entries())if((n+=c)>=count/2)return i;
    return 'over 24';
  };
  const describe=counts=>{
    const total=counts.reduce((n,v)=>n+v,0);
    return [total,...counts.map(n=>pct(n,total))];
  };
  const observed=Object.fromEntries(Object.entries(hist).map(([key,row])=>[key,describe(row)]));
  const firstCDF=thresholds.map(n=>pct(firstBy[n],count));
  for(const n of thresholds)assert.ok(Math.abs(exact.reached[n]-firstBy[n]/count)<0.008);
  assert.equal(latest,24);
  assert.ok(Math.abs(totalFirst/count-exact.mean)<0.1);
  if(initial===1)assert.equal(bonuses,count*cases);
  return {observed,firstCDF,meanCases:fixed(totalFirst/count),latest,complete:pct(saturated,count),
    bonusRate:pct(bonuses,count*cases),meanCredits:fixed(credits/count),selected:pct(booked,count),
    medianCase:median(at),archive:pct(archive,count),medianArchiveCase:median(earned)};
}

const freshRun=benchmark(0);
console.log('Accounts per cohort',count,'cases each',cases);
console.table(freshRun.observed);
const {observed,...first}=freshRun;
console.log('Fresh',first);
for(const [label,initial] of [['half',.5],['complete',1]]){
  const {observed:dist,...record}=benchmark(initial);
  assert.deepEqual(dist,observed);
  console.log(label,record);
}
// Hypothesis only. Additional designs here are simulation placeholders, never
// game catalog entries. The larger-pool port uses the reference tier sizes.
const expanded=[14,8,4,2].map((n,i)=>keys[i].concat(Array.from({length:n-keys[i].length},(_,j)=>'sim'+i+'-'+j)));
for(const initial of [0,.5,1]){
  const {observed:dist,bonusRate,complete,meanCredits}=benchmark(initial,expanded);
  if(initial===0)assert.ok(bonusRate<first.bonusRate);
  assert.deepEqual(dist,observed);
  console.log('Expanded candidate',{initial,bonusRate,complete,meanCredits});
}

function play(kind){
  let s=fresh(SEASON_START),minutes=0,chromeWeek=0,passWeek=0;
  const ctx={now:SEASON_START,age:18,country:'US',garage:true,wardrobe:true,sandbox:true};
  const apply=a=>{s=transact(s,{id:'t'+s.revision,revision:s.revision,...a},ctx);};
  const event=event=>apply({type:'event',event});
  const high=kind==='high spend';
  const casual=kind==='casual';
  apply({type:'pin',item:'midnight_chrome'});
  if(high){
    apply({type:'payment',product:'gem_pack_14000'});
    apply({type:'buy',item:'midnight_chrome'});
    apply({type:'cases',count:10});
    apply({type:'buy',item:'aurora_shift_set'});
  }
  if(kind==='pass only')apply({type:'payment',product:'ultra_pass_california_nights'});
  for(let w=0;w<12;w++){
    for(let d=0;d<7;d++){
      ctx.now=SEASON_START+(7*w+d)*86_400_000;
      if(!casual||d===0)event('daily');
      if(d!==0)continue;
      for(const goal of Object.keys(GOALS).slice(0,casual?3:10)){
        event(goal);
        minutes+=3;
      }
      if(!casual)event(kind==='crew'?'crew':'solo');
      if(!high&&!chromeWeek&&s.owned.includes('midnight_chrome'))chromeWeek=w+1;
      if(!passWeek&&s.seasons[SEASON]?.level===30)passWeek=w+1;
    }
    if(w===3 && kind==='active'){
      assert.equal(s.gems,300);
      assert.equal(s.cases.length,8);
      assert.equal(s.milestones,3); // 5 already consumed
    }
  }
  return {minutes,cases:s.cases.length,chromeWeek,passWeek,saved:high?0:500,
    issued:s.history.reduce((n,e)=>n+Math.max(0,e.gems),0),spent:s.history.reduce((n,e)=>n+Math.max(0,-e.gems),0),
    wallet:s.gems,banked:s.milestones,cents:s.history.reduce((n,e)=>n+e.cents,0)};
}
const tracks=Object.fromEntries(['casual','active','solo','crew','pass only','high spend'].map(k=>[k,play(k)]));
assert.deepEqual(tracks.solo,tracks.crew);
assert.equal(tracks.active.wallet,900);
assert.equal(tracks['pass only'].wallet,1400);
assert.equal(tracks.active.cases,24);
assert.equal(tracks['pass only'].cases,24);
assert.equal(tracks.active.chromeWeek,3);
console.table(tracks);
