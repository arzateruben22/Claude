// Pure v1 Ultra ledger. Shared by the local sandbox and a trusted server adapter.
// Do not derive Context from an RPC body. A write must persist state and receipt
// together, conditional on the expected revision, before revealing its result.
export type Tier = 'common' | 'rare' | 'epic' | 'ultra';
export const GOALS = {
  miles: 'Drive an active mile', clean: 'Complete a clean drive', heat: 'Raise Pursuit heat',
  escape: 'Escape a Pursuit', exit: 'Take a freeway exit to a venue',
  lot57: 'Visit the taproom', stoppage: "Visit Vega & Vinnie’s", darts: 'Play darts',
  pool: 'Play pool', photo: 'Take a Photo Mode shot',
};
export type Goal = keyof typeof GOALS;
export type Activity = Goal | 'daily' | 'solo' | 'crew' | 'tutorial' | 'career' | 'achievement';
// Where gems are found while driving (FOUND below): on the road in Pursuit, or on a ride of the loop track.
export type Find = 'road' | 'ride';
export type Context = {
  now: number; age: number; country: string; wardrobe: boolean; garage: boolean; crew?: boolean;
  sandbox?: boolean; verified?: boolean; signedIn?: boolean;
  // A build whose checkout is closed (the public web preview, the iPhone app without the sandbox cloud wallet). The
  // client wallet sets it; the server never does.
  preview?: boolean;
  random?: (max: number) => number; purchaseAt?: number; expiresAt?: number;
  off?: ('checkout' | 'projects' | 'pass' | 'cases' | 'rewards' | 'social')[];
};
export type Intent =
  | { type: 'event'; event: Activity }
  | { type: 'found'; from: Find; gems: number }
  | { type: 'payment'; product: string }
  | { type: 'cases'; count: 1 | 10 }
  | { type: 'open' | 'dismiss' | 'cancelClub' | 'signIn' }
  | { type: 'pin' | 'buy' | 'redeem' | 'bundle' | 'cash'; item: string }
  | { type: 'equip'; item: string; slot?: string };
export type Action = Intent & { id: string; revision: number };
export type Product = { id:string; name:string; gems:number; cents:number; kind:'pack'|'starter'|'club'|'pass' };
export type Item = {
  id:string; name:string; slot:string; hex:string; gems:number; credits:number;
  tier?:Tier; kind:'case'|'project'|'archive'|'pass'|'wrap'|'collection';
  // From cases only: no direct gem price, no Style Credit redemption, never in a bundle or project (the Tempesta).
  caseOnly?:true;
};
export type Pool = Record<Tier, string[]>;
export type Result = { tier:Tier; item:string; bonus:number };
export type Quote = { revision:number;
  rows: {tier:Tier; bp:number; items:string[]; bonus:number}[];
  // The next case was issued under the rules before 2026-12-23 (oldCase): it keeps them.
  old:boolean;
  // The Tempesta on the next case: its exact chance in basis points. `forced`: an old case that its old promise makes the
  // Tempesta (10000). Never true for a case issued since.
  tempesta: {bp:number; owned:boolean; forced:boolean} };
// `odds`: the four tier chances the case was issued with, in basis points (ODDS), kept in the case like its pool. A case
// without them was issued before 2026-12-23 and keeps the rules of that day (OLD_RULE).
export type Case = { id:string; version:number; pool:Pool; odds?:number[]; source:'earned'|'gems'|'starter'; cost:number };
export type Entry = { id:string; at:number; label:string; gems:number; credits:number; cents:number;
  grants:string[]; product?:string; removed?:string[]; fingerprint:string; draw?:Result; earned:number; purchased:number };
export type Ledger = {
  version:1; revision:number; clock:number;
  gems:number; earned:number; purchased:number; styleCredits:number;
  owned:string[]; equipped:Record<string,string>; history:Entry[];
  pinned:string; milestones:number; projects:Record<string,{remaining:number;applied:number}>;
  cases:Case[]; reveal:Result|null;
  // The counters of the rules before 2026-12-23. A new ledger has none. One that holds them keeps them, and only opening a
  // case issued under those rules reads or moves them (absent: 0).
  epicMisses?:number; ultraMisses?:number; tempestaMisses?:number;
  // Today's finds (FOUND): the Pacific day they were written on, the road's gems and the rides. Absent before 2026-12-21:
  // read as none. The ledger's clock never goes back, so a day once left is never counted, or paid, again.
  found?:{day:string; road:number; rides:number};
  starter:boolean; firstPack:boolean; clubUntil:number; clubRenew:boolean;
  goals:Record<string,Goal[]>; seasons:Record<string,{level:number;premium:boolean}>;
  claims:string[]; retired:string[]; refunds:{id:string; status:'pending'|'review'|'reversed'; reason:string}[];
};

export const VERSION = 1;
export const TIERS: Tier[] = ['common','rare','epic','ultra'];
export const CASE_PRICES = { 1:150, 10:1350 };
// The odds of every case, earned and bought alike, in basis points (60 / 30 / 9 / 1 %; owner, 2026-12-23: "No don't make a
// guaranteed deal or anything like that. Keep it like crash royale."). They never move: no counter, no guarantee, no rise.
// Each tier's share splits evenly over its items the player does not own yet.
export const ODDS:readonly number[] = Object.freeze([6000,3000,900,100]);
// Only for a case issued before 2026-12-23 (no `odds` in it): what it was issued with. An Epic by the 8th case, an Ultra by
// the 24th, 10 % Ultra after 12 misses, the Tempesta by the 4th. When no such case is left anywhere, this can all go.
export const OLD_RULE = { epic:8, ultra:24, boostAfter:12, tempesta:4 };
// The Tempesta (owner, 2026-12-17 ~7:41 PM PT, "the middle route"; built 2026-12-21): the fastest earnable car comes only
// from After Hours Cases, at Epic (tier 3 of 4). Bought and earned cases share its odds; no number of cases is sure to bring
// it (owner, 2026-12-23; until then case 4 did), and no driving goal does. It is the
// one case item never sold directly (no gems, no Style Credits, no money, no cash): the owner's stated exception.
// `car` is its id in src/game/cars.ts. The numbers: PROJECT_OC_MONETIZATION.md "The Tempesta from cases".
export const TEMPESTA = { item:'tempesta', car:'rossini-corsa', tier:'epic' as Tier };
// Luna (owner, 2026-12-22, "her rarity will be 3/4"): the first character in the cases, at Epic (tier 3 of 4). Looks only:
// every character drives the same. An ordinary Epic in every rule: the same odds table, no guarantee, the same direct
// price (675 gems or 225 Style Credits). Five Epic items share the tier's 9%.
// THE SWITCH: `on` went to true on 2026-12-22, when her model came into the game (CLAUDE.md: nothing is offered before it
// exists). Off, she is in no pool, draw, price or menu. A ledger that already names her still loads: her id stays known, and a
// case whose snapshot holds her simply cannot draw her. After changing it run `npm run store:sync`; ship game and server
// together, so the odds shown before a purchase are the odds of the case the server issues.
export const LUNA = { item:'luna', character:'luna' as const, tier:'epic' as Tier, on:true };
// The OC Halo (owner, 2026-12-23: "both"; "Keep it like crash royale"; "it starts at the starter car's speed, then gets the
// Vela E's speed once they've earned that car. Nobody waits, and nobody pays for speed."): a car body in the cases, at Epic
// (tier 3 of 4), and always buyable directly at any Epic's price (675 gems or 225 Style Credits). An ordinary Epic in every
// rule: the same odds table, no guarantee, no counter. Six Epic items share the tier's 9%. It sells no speed: while it is on,
// the car driven is `before`, and `after` once the player has earned that one (src/ultra/haloDrive.ts).
// THE SWITCH: `on` goes to true in the build where its model is in the game (nothing is offered before it exists), and not
// sooner. Off, it is in no pool, draw, price, list or card; a ledger that names it still loads. After changing it run
// `npm run store:sync`; ship game and server together. tests/halo-cases.mjs checks both states.
export const HALO = { item:'oc_halo', before:'rossini-gt', after:'vela-e', tier:'epic' as Tier, on:false };
// Gems found while driving (owner, 2026-12-17: "open cases by earning gems through the game"; 2026-12-21: the Autopilot's
// line of gems and the loop track; owner-refs/briefs/pursuit-drops-2026-12-21.md). Real Ultra Gems, earned by driving, so they
// join the earned balance and nothing about cases changes. The limits live here, in the ledger, and not in the game, so the
// server's copy keeps the same ones by its own clock:
//   road  at most this many in one Pacific day, whatever number of runs, tabs or devices bring them
//   ride  one full ride of the loop track, outside the road's limit, `rides` times a Pacific day
// A run or ride is written once, when it ends. What the day has no room for is never written: the game pays that part in
// in-game cash (src/game/pursuit/drops-table.ts DROPS.gems.cash).
export const FOUND = { road:15, ride:40, rides:1 };
export const FOUND_LABEL:Record<Find,string> = { road:'Found on the road', ride:'Found on the loop track' };
// The Rooftop Key (owner, 2026-12-21, "Yes to all"): opens the roof deck of The Schefller, a place and never power. A Rare
// case item and always buyable directly: 300 gems, 100 Style Credits or `cash` in-game cash. One switch: while `on` is
// false it is in no case pool and nothing can sell, redeem or show it (nothing is offered before it exists). Turn it on
// only in the build where the lift reaches the roof. tests/rooftop-key.mjs checks both states.
export const ROOFTOP_KEY = { item:'rooftop_key', tier:'rare' as Tier, cash:12000, on:true as boolean };
export const FIRST_PACK_PERCENT = 10;
export const US_ONLY = ['US'];
export const FUTURE_THEMES = ['Coastal Luxury','After Hours','Midnight Racing',"Billionaire’s Club"];
export const PRODUCTS:Product[] = [
  ...[[100,99],[200,199],[300,299],[400,399],[500,499],[1100,999],[2400,1999],[6500,4999],[14000,9999]]
    .map(([gems,cents])=>({id:(gems>100 && gems<500?'top_up_':'gem_pack_')+gems, name:gems.toLocaleString('en-US')+' Ultra Gems', gems,cents,kind:'pack' as const})),
  {id:'starter',name:'Starter pack',gems:500,cents:299,kind:'starter'},
  {id:'club',name:'OC Ultra Club',gems:0,cents:499,kind:'club'},
  {id:'ultra_pass_california_nights',name:'California Nights Ultra Pass',gems:0,cents:999,kind:'pass'},
];
export const BUNDLES = [
  {id:'pacific',name:'Pacific Coast',items:['custom_plate','midnight_chrome'],discount:15},
  {id:'after_dark',name:'After Dark',items:['nightfall_tailoring','silverline_racing'],discount:20},
];
export const POOL:Pool = {
  common:['coastal_plate_frame','coastline_tee','orange_grove_tee'], rare:['pacific_tide_underglow','nightwave_bomber','pier_club_jacket',...(ROOFTOP_KEY.on?[ROOFTOP_KEY.item]:[])],
  epic:['prism_garage_lighting','prism_street_set','santa_ana_set',TEMPESTA.item,...(LUNA.on?[LUNA.item]:[]),...(HALO.on?[HALO.item]:[])], ultra:['aurora_wrap','aurora_shift_set','high_tide_set'],
};
export const BONUSES:Record<Tier,number> = {common:10,rare:25,epic:75,ultra:250};
const exact:Record<Tier,number> = {common:50,rare:100,epic:225,ultra:500};
const direct:Record<Tier,number> = {common:150,rare:300,epic:675,ultra:1500};

function cosmetic(id:string,name:string,slot:string,hex:string,kind:Item['kind'],tier?:Tier,gems=0):Item {
  return {id,name,slot,hex,kind,tier,gems:tier && kind==='case'?direct[tier]:gems,credits:tier?exact[tier]:0};
}
const projects:[string,string,number,string,string][] = [
  ['custom_plate','Custom plate',100,'plate','#add4f5'],
  ['dance_animation','Dance animation',200,'emote','#ff906a'],
  ['animated_underglow','Animated underglow',300,'light','#f669cc'],
  ['phone_theme','Phone theme',300,'phone','#54cee0'],
  ['midnight_chrome','Midnight Chrome',500,'paint','#324257'],
  ['exhaust_sound_set','Exhaust sound set',500,'exhaust','#9dbdda'],
  ['designer_outfit_collection','Designer outfits',600,'outfit','#cea282'],
  ['crew_arrival','Crew Arrival',700,'arrival','#cedeef'],
  ['butterfly_doors','Butterfly doors',800,'doors','#93c4d3'],
  ['hypercar_body_kit','Hypercar body kit',1000,'body','#956847'],
  ['penthouse_interior','Penthouse interior',1500,'home','#dcb471'],
  ['nightclub_party_theme','Nightclub party',2000,'theme','#ca8cff'],
  ['yacht_party_theme','Yacht party',2500,'theme','#65b2d1'],
  ['nightfall_tailoring','Nightfall Tailoring',600,'outfit','#563453'],
  ['silverline_racing','Silverline Racing',900,'outfit','#bccee5'],
];
// Manifest v1 maps each free:N / premium:N to a working finish or badge.
// Use separate IDs to leave room for the unbuilt clothing, interiors, etc.
const nightDesigns:[string,string,string,string][] = [
  ['Sunset Pier','#dc7353','Balboa Varsity','#9b273f'],
  ['Foam Line','#ccfbf4','Night Ferry','#172957'],
  ['Sunset Crew','#d28871','Catalina Silver','#c6cdd9'],
  ['Sandbar','#cea075','Newport Navy','#1a294e'],
  ['Boardwalk','#bf8a60','Oceanfront','#144261'],
  ['Pier Wave','#28d8e7','Pacific Swing','#674fb4'],
  ['Shore Break','#80c6d2','Cypress','#173f43'],
  ['Orchard','#8fa15b','Cove','#037887'],
  ['Palm Stamp','#51b880','Last Light','#f56c7e'],
  ['Dune Mirror','#dbaf80','Seabreeze','#85a7be'],
  ['Little Aloe','#72bb95','Canyon','#913429'],
  ['Sandstone','#db9371','Venice','#3f4fcd'],
  ['Overlook','#99b7db','Crew Album','#ecb65b'],
  ['Highway','#598098','Lighthouse Steel','#b6c5dc'],
  ['Coast Road','#7ab4b5','Pier Sunset','#e96949'],
  ['Bonfire','#d94b29','Breakwater','#227581'],
  ['Jetty','#638699','Bluff View','#c6815f'],
  ['Faded Indigo','#7081af','Skyline Denim','#183861'],
  ['Dockside','#638ca7','Laguna Saddle','#b35f2c'],
  ['Low Five','#ed905e','Marina Two Step','#885ccb'],
  ['Beach Club','#e3c79d','Palm Court','#166845'],
  ['Westbound','#7f71ab','Horizon','#d15d92'],
  ['Moonrise','#c9cfef','Beach House','#fbe4c8'],
  ['Boardwalk Blue','#457596','Coastal Copper','#b45537'],
  ['Fogbank','#adbed4','Coral Cove','#fe694f'],
  ['Pier Lean','#d8aa94','West Coast','#fcc146'],
  ['Surf Shop','#56b4cf','Afterglow','#e94370'],
  ['Paddleboard','#dba572','Rooftop','#343065'],
  ['Salt Air','#b5dbde','Golden Hour','#daa23e'],
  ['California Nights','#7dbeff','Pacific Club','#6d44ae'],
];
export const PASS = nightDesigns.map(([f,fh,p,ph],i)=>{
  const make=(premium:boolean,name:string,hex:string)=>{
    const slot=(i%2===0)!==premium?'paint':'award';
    return cosmetic('cn_'+(premium?'premium_':'free_')+(i+1),name+(slot==='paint'?' wrap':' badge'),slot,hex,'pass');
  };
  return {level:i+1,free:make(false,f,fh),premium:make(true,p,ph),gems:(i+1)%6===0?100:0};
});
const clubDesigns = ['#8da9de','#b52a60','#537571','#dd9fcc','#468db1','#fc9b4a','#de493b','#f4b641','#c4613f','#4c4690','#6b3c5e','#96c9cf'];
const KEY=cosmetic(ROOFTOP_KEY.item,'Rooftop Key','key','#36cfd6','case','rare');
// Every id a ledger may name. ITEMS is what the game offers today (Luna, the OC Halo and the Rooftop Key only while their switches are on).
const CATALOG:Item[] = [
  cosmetic('coastal_plate_frame','Coastal plate frame','plate','#90d8ef','case','common'),
  cosmetic('coastline_tee','Coastline','outfit','#f7ebd8','case','common'),
  cosmetic('orange_grove_tee','Orange Grove','outfit','#ee7f1d','case','common'),
  cosmetic('pacific_tide_underglow','Pacific Tide','light','#2dd3ea','case','rare'),
  cosmetic('nightwave_bomber','Nightwave','outfit','#223479','case','rare'),
  cosmetic('pier_club_jacket','Pier Club','outfit','#17523f','case','rare'),
  cosmetic('prism_garage_lighting','Prism lighting','garage','#ae6eff','case','epic'),
  cosmetic('prism_street_set','Prism Street','outfit','#7040ac','case','epic'),
  cosmetic('santa_ana_set','Santa Ana','outfit','#b98a56','case','epic'),
  KEY,
  {id:TEMPESTA.item,name:'Tempesta',slot:'car',hex:'#f5c518',kind:'case',tier:'epic',gems:0,credits:0,caseOnly:true},
  cosmetic(LUNA.item,'Luna','character','#efe3d2','case',LUNA.tier),
  cosmetic(HALO.item,'OC Halo','body','#d2d5db','case',HALO.tier),
  cosmetic('aurora_wrap','Aurora','paint','#9edee2','case','ultra'),
  cosmetic('aurora_shift_set','Black Crown','outfit','#ccb086','case','ultra'),
  cosmetic('high_tide_set','High Tide','outfit','#0f6f78','case','ultra'),
  // Archive v1 consists entirely of usable, redemption-only variants.
  cosmetic('archive_steel','Steel badge','award','#bdc5dc','archive','common'),
  cosmetic('archive_blue_hour','Blue Hour wrap','paint','#345ea4','archive','rare'),
  cosmetic('archive_orchid','Orchid badge','award','#bc64c7','archive','epic'),
  cosmetic('archive_afterlight','Afterlight wrap','paint','#41af91','archive','ultra'),
  ...projects.map(([id,name,gems,slot,hex])=>cosmetic(id,name,slot,hex,'project',undefined,gems)),
  cosmetic('oc_vespera','OC Vespera','body','#621c32','collection'),
  cosmetic('starter_wrap','First Light wrap','paint','#ee7250','wrap'),
  ...clubDesigns.map((hex,i)=>cosmetic('club_'+String(i+1).padStart(2,'0'),'Club '+(i+1)+' wrap','paint',hex,'wrap')),
  ...PASS.flatMap(p=>[p.free,p.premium]),
];
const offered=(id:string)=>(LUNA.on||id!==LUNA.item)&&(HALO.on||id!==HALO.item)&&(ROOFTOP_KEY.on||id!==ROOFTOP_KEY.item);
export const ITEMS:Item[] = CATALOG.filter(i=>offered(i.id));
// (Luna, the OC Halo and the key are always known by id, so an owner's wallet and an issued case still read if a switch goes back off)
const byId=new Map(CATALOG.map(i=>[i.id,i]));
function check(value:unknown,msg:string):asserts value {
  if(!value)throw new Error(msg);
}
export function item(id:string):Item {
  const i=byId.get(id);
  check(i,'Unknown cosmetic');
  return i;
}
export function available(id:string,ctx:Context):boolean {
  const def=byId.get(id);
  if(!def||!offered(id))return false;
  if(id===ROOFTOP_KEY.item)return true;
  if(def.kind==='project'){
    if(id==='nightfall_tailoring'||id==='silverline_racing')return ctx.wardrobe;
    if(id==='crew_arrival')return !!ctx.crew && !ctx.off?.includes('social');
    return id==='custom_plate'||id==='midnight_chrome';
  }
  if(id==='aurora_wrap'||id==='oc_vespera'||id===HALO.item)return ctx.garage;
  return def.slot!=='outfit'||ctx.wardrobe;
}
// Paid cases and gems spent on cases: 13+, the same as every other purchase (owner, 2026-12-21; was 18+). US only, off
// where `cases` is disabled (Belgium). Under 18 the parent-or-guardian yes is asked on the review and enforced by the
// server for money (ultra_authorize).
export function allowedCases(ctx:Context):boolean {
  return ctx.age>=13 && US_ONLY.includes(ctx.country) && ctx.wardrobe && ctx.garage && !ctx.off?.includes('cases');
}
export function clubActive(ledger:Ledger,now:number){return ledger.clubUntil>now;}
export function price(ledger:Ledger,id:string) {
  if(ledger.owned.includes(id))return 0;
  const current=item(id).gems;
  const progress=ledger.projects[id];
  return progress?Math.min(progress.remaining,Math.max(0,current-100*progress.applied)):current;
}
export function bundlePrice(ledger:Ledger,id:string) {
  const b=BUNDLES.find(x=>x.id===id);
  check(b,'Unknown bundle');
  return Math.ceil(b.items.reduce((sum,key)=>sum+price(ledger,key),0)*(100-b.discount)/100);
}

// Pacific-local calendar days use UTC date arithmetic, never 24 hours added
// to a local instant. Both DST transitions therefore have one daily claim.
const DAY=86_400_000;
const formatDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
export const SEASON='2026-12-14';
const start=Date.parse(SEASON);
const key=(epoch:number)=>new Date(epoch).toISOString().slice(0,10);
function midnight(date:number){
  const seven=date+7*3_600_000;
  return formatDay.format(seven)===key(date)?seven:seven+3_600_000;
}
export const SEASON_START=midnight(start);
export const SEASON_END=midnight(start+28*DAY);
export function seasonActive(now:number){return now>=SEASON_START && now<SEASON_END;}
export function calendar(now:number){
  const day=formatDay.format(now);
  const date=Date.parse(day);
  const season=start+Math.floor((date-start)/(28*DAY))*28*DAY;
  const index=Math.floor((date-season)/(7*DAY))+1;
  const week=season+(index-1)*7*DAY;
  return {day,week:key(week),season:key(season),index,end:midnight(season+28*DAY),
    nextWeek:midnight(week+7*DAY),nextDay:midnight(date+DAY)};
}
export function clubWrap(now:number){return 'club_'+formatDay.format(now).slice(5,7);}
export function featured(now:number):Item[]{
  const week=Math.floor(Date.parse(calendar(now).week)/(7*DAY));
  const shelf=['custom_plate','coastal_plate_frame','midnight_chrome','pacific_tide_underglow','prism_garage_lighting'];
  return [0,1,2].map(n=>item(shelf[(week+n)%shelf.length]));
}
export function topUp(s:Ledger,cost:number){
  if(s.gems>=cost)return null;
  for(const product of PRODUCTS.filter(p=>p.kind==='pack')){
    const bonus=s.firstPack?0:product.gems*FIRST_PACK_PERCENT/100;
    const leftover=s.gems+product.gems+bonus-cost;
    if(leftover>=0)return {product,bonus,leftover};
  }
  return null;
}

export function fresh(now:number):Ledger {
  check(Number.isSafeInteger(now) && now>=0,'Invalid clock');
  return {version:1,revision:0,clock:now,gems:0,earned:0,purchased:0,styleCredits:0,
    owned:[],equipped:{},history:[],pinned:'',milestones:0,projects:{},cases:[],
    reveal:null,starter:false,firstPack:false,clubUntil:0,clubRenew:false,
    goals:{},seasons:{},claims:[],retired:[],refunds:[]};
}

function natural(n:number){return Number.isSafeInteger(n) && n>=0;}
function validate(s:Ledger){
  check(s.version===VERSION,'Unsupported ledger version');
  check([s.revision,s.clock,s.gems,s.earned,s.purchased,s.styleCredits,s.milestones,s.clubUntil].every(natural)
    && s.gems===s.earned+s.purchased,'Invalid balance or overflow');
  check(s.owned.every(k=>typeof k==='string' && !!k) && new Set(s.owned).size===s.owned.length,'Invalid ownership');
  check(s.history.length===s.revision,'Corrupt history');
  const {ultra,tempesta:t}=counters(s);
  weights(counters(s).epic,ultra);
  check(natural(t)&&t<OLD_RULE.tempesta&&(t===0||!s.owned.includes(TEMPESTA.item)),'Invalid Tempesta counter');
  // Reachable states never have both old promises due on one open (tempestaDue pulls the Tempesta one case earlier).
  check(t+1<OLD_RULE.tempesta||ultra+1<OLD_RULE.ultra,'Invalid guarantee counters');
  const f=s.found;
  check(!f||/^\d{4}-\d\d-\d\d$/.test(f.day)&&natural(f.road)&&f.road<=FOUND.road&&natural(f.rides)&&f.rides<=FOUND.rides,'Invalid finds');
  for(const p of Object.values(s.projects))check(natural(p.remaining) && natural(p.applied),'Invalid project');
  for(const p of Object.values(s.seasons))check(natural(p.level) && p.level<=PASS.length && typeof p.premium==='boolean','Invalid season');
}
// ---- A case issued before 2026-12-23 keeps the rules it was issued with. Nothing below, down to misses(), touches any other.
export function oldCase(c?:Case):boolean {return !!c && c.odds===undefined;}
const counters=(s:Ledger)=>({epic:s.epicMisses??0,ultra:s.ultraMisses??0,tempesta:s.tempestaMisses??0});
export function weights(epic:number,ultra:number):number[] {
  check(natural(epic)&&natural(ultra)&&epic<=ultra&&epic<OLD_RULE.epic&&ultra<OLD_RULE.ultra,'Invalid guarantee counters');
  if(ultra+1===OLD_RULE.ultra)return [0,0,0,10000];
  const boosted=ultra>=OLD_RULE.boostAfter;
  const bp=boosted?1000:100;
  return epic+1===OLD_RULE.epic?[0,0,10000-bp,bp]:[6100-bp,3000,900,bp];
}
// The Tempesta came on the open that would make its counter reach 4. If the Ultra promise would land on that same open, the
// Tempesta comes one open earlier instead, so both hold (an Epic also meets the Epic one).
export function tempestaDue(s:Pick<Ledger,'owned'|'ultraMisses'|'tempestaMisses'>):boolean {
  if(s.owned.includes(TEMPESTA.item))return false;
  const t=s.tempestaMisses??0;
  return t+1>=OLD_RULE.tempesta || (t+2===OLD_RULE.tempesta && (s.ultraMisses??0)+2===OLD_RULE.ultra);
}
// What the old cases still waiting are sure to bring when all are opened, even with the worst luck (they always stand first in
// line). `ultra` and `epic` (an Epic or better) mean an item, so not once the tier would only give Style Credits.
export function oldSure(s:Ledger):{n:number;tempesta:boolean;ultra:boolean;epic:boolean} {
  const held=s.cases.filter(oldCase), n=held.length, c=counters(s);
  const left=(tier:Tier)=>held.every(k=>k.pool[tier].some(id=>!s.owned.includes(id)));
  const tempesta=n>0&&!s.owned.includes(TEMPESTA.item)&&(tempestaDue(s)||n>=OLD_RULE.tempesta-c.tempesta);
  const ultra=n>=OLD_RULE.ultra-c.ultra&&left('ultra');
  // Three misses in step with the Ultra promise pull the Tempesta one case earlier (tempestaDue): an Epic by then, or an Ultra before.
  const pulled=!s.owned.includes(TEMPESTA.item)&&c.ultra-c.tempesta===OLD_RULE.ultra-OLD_RULE.tempesta&&n>=OLD_RULE.tempesta-1-c.tempesta;
  return {n,tempesta,ultra,epic:tempesta||ultra||left('ultra')&&(pulled||n>=OLD_RULE.epic-c.epic&&left('epic'))};
}
export function misses(tier:Tier,epic:number,ultra:number){
  return {epicMisses:tier==='ultra'||tier==='epic'?0:epic+1,ultraMisses:tier==='ultra'?0:ultra+1};
}
// ----
export function tierAt(bp:number[],roll:number):Tier {
  check(natural(roll)&&roll<10000,'Invalid case roll');
  for(let i=0;i<4;i++){
    if(roll<bp[i])return TIERS[i];
    roll-=bp[i];
  }
  throw new Error('Invalid case distribution');
}
function copyPool(pool:Pool):Pool {
  const snapshot={} as Pool;
  for(const tier of TIERS){
    const ids=pool[tier];
    check(Array.isArray(ids) && ids.length>0 && new Set(ids).size===ids.length &&
      ids.every(id=>{const i=byId.get(id);return i?.kind==='case' && i.tier===tier;}),'Invalid case pool');
    snapshot[tier]=[...ids];
  }
  return snapshot;
}
for(const tier of TIERS)Object.freeze(POOL[tier]);
Object.freeze(POOL);
export function quote(s:Ledger,_ctx?:Context):Quote {
  validate(s);
  const first=s.cases[0];
  if(first)check(first.version===VERSION,'Unknown case season');
  const pool=copyPool(first?first.pool:POOL);
  const own=first?.odds;
  check(own===undefined||Array.isArray(own)&&own.length===4&&own.every(natural)&&own.reduce((n,v)=>n+v,0)===10000,'Invalid case odds');
  const owned=s.owned.includes(TEMPESTA.item), old=oldCase(first), forced=old&&tempestaDue(s);
  const odds=forced?[0,0,10000,0]:old?weights(counters(s).epic,counters(s).ultra):own??ODDS;
  const rows=TIERS.map((tier,i)=>{
    const items=forced?(tier===TEMPESTA.tier?[TEMPESTA.item]:[]):pool[tier].filter(id=>offered(id)&&!s.owned.includes(id));
    return {tier,bp:odds[i],items,bonus:items.length||forced?0:BONUSES[tier]};
  });
  const epic=rows[TIERS.indexOf(TEMPESTA.tier)];
  const bp=epic.items.includes(TEMPESTA.item)?epic.bp/epic.items.length:0;
  return {revision:s.revision,rows,old,tempesta:{bp,owned,forced}};
}
// One item's exact chance on the next case, in basis points, from the same table the draw uses. 0: owned, not in that
// case's pool, or the next case is one from before 2026-12-23 whose old rules leave its tier no room. chanceNew: the same on
// a case issued now (a waiting case keeps the items and odds it was issued with, so the two differ while an older one is next).
export function chance(s:Ledger,id:string):number {
  const row=quote(s).rows.find(r=>r.items.includes(id));
  return row?row.bp/row.items.length:0;
}
export function chanceNew(s:Ledger,id:string):number {return chance({...s,cases:[]},id);}
// The items a case issued now can hold that the next case in line cannot.
export function newerItems(s:Ledger):string[] {
  const next=s.cases[0];
  return next?TIERS.flatMap(t=>POOL[t].filter(id=>!next.pool[t].includes(id)&&!s.owned.includes(id))):[];
}
// The Rooftop Key on the next case. No number of cases is sure to bring it: it is always for sale at its fixed prices.
export function keyQuote(s:Ledger):{owned:boolean;bp:number} {
  const owned=s.owned.includes(ROOFTOP_KEY.item), rare=quote(s).rows[TIERS.indexOf(ROOFTOP_KEY.tier)];
  return {owned,bp:rare.items.includes(ROOFTOP_KEY.item)?rare.bp/rare.items.length:0};
}
function random(max:number,ctx:Context){
  if(ctx.random && ctx.sandbox && !ctx.verified){
    const r=ctx.random(max);
    check(natural(r)&&r<max,'Invalid case roll');
    return r;
  }
  const buffer=new Uint32Array(1);
  const limit=Math.floor(0x100000000/max)*max;
  do{crypto.getRandomValues(buffer);}while(buffer[0]>=limit);
  return buffer[0]%max;
}
function openCase(s:Ledger,ctx:Context):Result {
  check(!s.reveal,'Finish the previous reveal');
  check(s.cases.length,'No unopened case');
  check(ctx.wardrobe && ctx.garage && !ctx.off?.includes('cases'),'Case rewards unavailable');
  const {rows,old}=quote(s,ctx);
  const tier=tierAt(rows.map(r=>r.bp),random(10000,ctx));
  const {items,bonus}=rows[TIERS.indexOf(tier)];
  const id=items.length?items[random(items.length,ctx)]:'';
  if(id)s.owned.push(id);
  else s.styleCredits+=bonus;
  if(old){
    const c=counters(s);
    Object.assign(s,misses(tier,c.epic,c.ultra));
    s.tempestaMisses=s.owned.includes(TEMPESTA.item)?0:c.tempesta+1;
  }else if(id===TEMPESTA.item && s.tempestaMisses)s.tempestaMisses=0;
  s.cases.shift();
  return s.reveal={tier,item:id,bonus};
}

function grant(s:Ledger,id:string) {
  if(s.owned.includes(id))return;
  s.owned.push(id);
  if(s.pinned===id)s.pinned='';
  delete s.projects[id];
}
function add(s:Ledger,n:number,paid=false){
  s.gems+=n;
  if(paid)s.purchased+=n;
  else s.earned+=n;
}
function debit(s:Ledger,cost:number){
  check(natural(cost) && cost>0,'Invalid price');
  check(s.gems>=cost,'Insufficient Ultra Gems');
  const earned=Math.min(cost,s.earned);
  s.earned-=earned;
  s.purchased-=cost-earned;
  s.gems-=cost;
}
function addCase(s:Ledger,source:Case['source'],id:string,cost=0) {
  s.cases.push({id,source,version:VERSION,cost,pool:copyPool(POOL),odds:[...ODDS]});
}
function assign(s:Ledger) {
  const id=s.pinned;
  if(!id)return;
  const project=s.projects[id]??={applied:0,remaining:item(id).gems};
  project.remaining=Math.min(project.remaining,Math.max(0,item(id).gems-100*project.applied));
  while(s.milestones && project.remaining>0){
    s.milestones--;
    project.applied++;
    project.remaining=Math.max(0,project.remaining-100);
  }
  if(!project.remaining)grant(s,id);
}
function claim(s:Ledger,key:string,amount:number){
  if(s.claims.includes(key))return false;
  s.claims.push(key);
  add(s,amount);
  return true;
}
function progress(s:Ledger,event:Activity,ctx:Context,id:string) {
  check(!ctx.off?.includes('rewards'),'Rewards temporarily unavailable');
  const {day,week,index}=calendar(ctx.now);
  switch(event){
    case 'daily':return claim(s,'day:'+day,5);
    case 'solo':
    case 'crew':return claim(s,'week:'+week,15);
    case 'tutorial':return claim(s,event,100);
    case 'career':return claim(s,event,50);
    case 'achievement':return claim(s,event,100);
  }
  check(Object.prototype.hasOwnProperty.call(GOALS,event),'Unknown objective');
  // Fill this week's slot first. A later, distinct play of the same goal
  // may make up one past week for pass levels only, never weekly rewards.
  const active=seasonActive(ctx.now) && !ctx.off?.includes('pass');
  const p=active?(s.seasons[SEASON]??={level:0,premium:false}):null;
  const current=s.goals[week]??=[];
  if(!current.includes(event)){
    current.push(event);
    if(current.length===3 || current.length===6){
      addCase(s,'earned',id);
      s.milestones++;
      assign(s);
    }
    if(current.length===5)add(s,25);
  }else{
    if(!p || p.level===PASS.length)return false;
    let matched=false;
    for(let i=0;i<index-1;i++){
      const past=s.goals[key(start+7*DAY*i)]??=[];
      if(!past.includes(event)){past.push(event);matched=true;break;}
    }
    if(!matched)return false;
  }
  if(p && p.level<PASS.length){
    const level=PASS[p.level++];
    grant(s,level.free.id);
    if(p.premium){
      grant(s,level.premium.id);
      add(s,level.gems);
    }
  }
  return true;
}
// What the Pacific day of ctx.now has had, and what it still has room for.
export function foundToday(s:Pick<Ledger,'found'>,now:number){
  const {day}=calendar(now);
  return s.found?.day===day?s.found:{day,road:0,rides:0};
}
export function foundLeft(s:Pick<Ledger,'found'>,ctx:Pick<Context,'now'|'off'>):Record<Find,number> {
  if(ctx.off?.includes('rewards'))return {road:0,ride:0};
  const {road,rides}=foundToday(s,ctx.now);
  return {road:FOUND.road-road,ride:rides<FOUND.rides?FOUND.ride:0};
}
function find(s:Ledger,from:Find,gems:number,ctx:Context) {
  check(!ctx.off?.includes('rewards'),'Rewards temporarily unavailable');
  check(from==='road'||from==='ride','Unknown find');
  // No run or ride holds more than a whole day's worth. A bigger claim is not trimmed to the limit, it is refused.
  check(natural(gems)&&gems>0&&gems<=FOUND[from],'Invalid find');
  const paid=Math.min(gems,foundLeft(s,ctx)[from]);
  if(!paid)return false;
  const {day,road,rides}=foundToday(s,ctx.now);
  s.found={day,road:road+(from==='road'?paid:0),rides:rides+(from==='ride'?1:0)};
  add(s,paid);
  return true;
}
function signIn(s:Ledger,ctx:Context){
  check(ctx.signedIn,'Sign in to claim Club rewards');
  check(clubActive(s,ctx.now),'Club subscription inactive');
  return claim(s,'club:'+calendar(ctx.now).day,40);
}
function sandboxMonth(now:number) {
  const date=new Date(now);
  const day=date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth()+1,1);
  const last=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  return date.setUTCDate(Math.min(day,last));
}
function purchase(s:Ledger,product:Product,ctx:Context,id:string){
  check(ctx.verified || ctx.sandbox,'Unverified transaction');
  // The panel hides real-money products where checkout is closed; refuse them here as well, so no call path can
  // grant a paid product's gems in such a build, even in the no-charge test wallet (review 2026-12-16).
  check(ctx.verified || !ctx.preview,'Checkout is closed in this build');
  // Only the server's verified settlement of an already approved order may
  // outlive the offer. New orders still go through the eligibility review.
  check(ctx.verified || (ctx.age>=13 && US_ONLY.includes(ctx.country) && !ctx.off?.includes('checkout')),'Checkout unavailable');
  check(!s.refunds.some(r=>r.id===id),'Revoked transaction');
  const paidAt=ctx.verified?ctx.purchaseAt??ctx.now:ctx.now;
  check(natural(paidAt) && paidAt<=ctx.now,'Invalid transaction time');
  switch(product.kind){
    case 'pack':
      add(s,product.gems,true);
      if(!s.firstPack)add(s,product.gems*FIRST_PACK_PERCENT/100);
      s.firstPack=true;
      break;
    case 'starter':
      check(ctx.verified || allowedCases(ctx),'Paid cases unavailable');
      check(!s.starter,'Starter pack already claimed');
      add(s,product.gems,true);
      grant(s,'starter_wrap');
      addCase(s,'starter',id);
      s.starter=true;
      break;
    case 'club':{
      check(ctx.signedIn,'Sign in to join Club');
      if(!ctx.verified)check(!clubActive(s,ctx.now),'Already subscribed');
      const until=ctx.verified?ctx.expiresAt:sandboxMonth(paidAt);
      check(until!==undefined && natural(until) && until>paidAt,'Invalid subscription period');
      if(until>s.clubUntil){
        s.clubUntil=until;
        s.clubRenew=until>ctx.now;
      }
      grant(s,clubWrap(paidAt));
      if(ctx.signedIn && !ctx.verified && clubActive(s,ctx.now))signIn(s,ctx);
      break;
    }
    case 'pass':{
      check((ctx.verified || !ctx.off?.includes('pass')) && seasonActive(paidAt),'Pass unavailable for this season');
      const p=s.seasons[SEASON]??={level:0,premium:false};
      check(!p.premium,'Pass already owned');
      p.premium=true;
      for(const level of PASS.slice(0,p.level)){
        grant(s,level.premium.id);
        add(s,level.gems);
      }
      break;
    }
  }
}
function buyable(s:Ledger,id:string,ctx:Context) {
  const def=item(id);
  check(!def.caseOnly,'The Tempesta comes only from After Hours Cases');
  check(available(id,ctx) && !s.retired.includes(id),'Cosmetic unavailable');
  check(!s.owned.includes(id),'Already owned');
  return def;
}
function fingerprint(a:Action){
  if(a.type==='found')return JSON.stringify([a.type,a.from,a.gems]);
  return JSON.stringify([a.type,'item' in a?a.item:null,'product' in a?a.product:null,
    'event' in a?a.event:null,'count' in a?a.count:null,'slot' in a?a.slot:null]);
}
// Only clone the containers mutated by an action. The case snapshots and prior
// receipts are append-only. History amounts always describe the committed delta.
function draft(s:Ledger):Ledger {
  validate(s);
  return {...s,history:s.history.slice(),cases:s.cases.slice(),owned:s.owned.slice(),equipped:{...s.equipped},
    projects:structuredClone(s.projects),claims:s.claims.slice(),retired:s.retired.slice(),refunds:s.refunds.slice(),
    goals:structuredClone(s.goals),seasons:structuredClone(s.seasons)};
}
function commit(prev:Ledger,s:Ledger,ctx:Context,id:string,signature:string,label:string,cents=0,draw?:Result,product?:string,removed?:string[]) {
  check(natural(ctx.now) && ctx.now>=prev.clock,'Backdated transaction');
  if(s.owned.includes('aurora_wrap') && s.owned.includes('aurora_shift_set'))grant(s,'oc_vespera');
  s.clock=ctx.now;
  s.revision++;
  s.history.push({id,at:ctx.now,label,cents,fingerprint:signature,draw,product,removed,
    gems:s.gems-prev.gems,credits:s.styleCredits-prev.styleCredits,
    earned:s.earned-prev.earned,purchased:s.purchased-prev.purchased,grants:s.owned.slice(prev.owned.length)});
  validate(s);
  return s;
}
export function transact(current:Ledger,a:Action,ctx:Context):Ledger {
  check(typeof a.id==='string' && a.id.trim().length>0 && a.id.length<=200,'Invalid request ID');
  const existing=current.history.find(e=>e.id===a.id);
  const signature=fingerprint(a);
  if(existing){
    check(existing.fingerprint===signature,'Request ID collision');
    return current;
  }
  check(current.revision===a.revision,'Stale quote. Refresh and confirm again.');
  const s=draft(current);
  let cents=0;
  let label:string=a.type;
  let draw:Result|undefined;
  switch(a.type){
    case 'event':
      if(!progress(s,a.event,ctx,a.id))return current;
      label=Object.prototype.hasOwnProperty.call(GOALS,a.event)?GOALS[a.event as Goal]:a.event;
      break;
    case 'found':
      if(!find(s,a.from,a.gems,ctx))return current;
      label=FOUND_LABEL[a.from];
      break;
    case 'payment':{
      const product=PRODUCTS.find(p=>p.id===a.product);
      check(product,'Unknown product');
      purchase(s,product,ctx,a.id);
      cents=product.cents;
      label=product.name;
      break;
    }
    case 'signIn':
      if(!signIn(s,ctx))return current;
      label='Club daily sign-in';
      break;
    case 'cancelClub':
      check(ctx.sandbox && !ctx.verified && s.clubRenew,'Manage this subscription with the provider');
      s.clubRenew=false;
      label='Club renewal cancelled';
      break;
    case 'cases':
      check(allowedCases(ctx) && !ctx.off?.includes('checkout'),'Paid cases unavailable');
      check(a.count===1 || a.count===10,'Invalid quantity');
      debit(s,CASE_PRICES[a.count]);
      for(let i=0;i<a.count;i++)addCase(s,'gems',a.id+'/'+i,CASE_PRICES[a.count]/a.count);
      label=a.count===1?'After Hours Case':'10 After Hours Cases';
      break;
    case 'open':
      draw=openCase(s,ctx);
      label='Opened After Hours Case';
      break;
    case 'dismiss':
      check(s.reveal,'No reveal pending');
      s.reveal=null;
      label='Reveal complete';
      break;
    case 'pin':
      check(!ctx.off?.includes('projects'),'Projects unavailable');
      if(a.item!=='')check(buyable(s,a.item,ctx).kind==='project','Not a project');
      s.pinned=a.item;
      assign(s);
      label=a.item?'Pinned '+item(a.item).name:'Cleared project';
      break;
    case 'buy':{
      check(ctx.age>=13 && !ctx.off?.includes('checkout'),'Purchases unavailable');
      const def=buyable(s,a.item,ctx);
      check(def.kind==='case'||def.kind==='project','No direct gem price');
      debit(s,price(s,a.item));
      grant(s,a.item);
      label=def.name;
      break;
    }
    case 'bundle':{
      check(ctx.age>=13 && !ctx.off?.includes('checkout'),'Purchases unavailable');
      const b=BUNDLES.find(x=>x.id===a.item);
      check(b && b.items.every(id=>available(id,ctx) && !s.retired.includes(id) && !item(id).caseOnly),'Unavailable bundle');
      debit(s,bundlePrice(s,b.id));
      for(const id of b.items)grant(s,id);
      label=b.name+' bundle';
      break;
    }
    case 'redeem':{
      const def=buyable(s,a.item,ctx);
      check(def.credits>0 && s.styleCredits>=def.credits,'Insufficient Style Credits');
      s.styleCredits-=def.credits;
      grant(s,a.item);
      label=def.name;
      break;
    }
    case 'cash':{
      // In-game cash lives in the player's own save, not in this ledger: wallet.ts checks the balance, and takes it once
      // this grant is in. The server can't see that balance, so it can only make sure the key is granted once.
      check(a.item===ROOFTOP_KEY.item,'No cash price');
      label=buyable(s,a.item,ctx).name+' for '+ROOFTOP_KEY.cash.toLocaleString('en-US')+' cash';
      grant(s,a.item);
      break;
    }
    case 'equip':{
      if(a.item===''){
        check(a.slot && Object.prototype.hasOwnProperty.call(s.equipped,a.slot),'Unknown slot');
        delete s.equipped[a.slot];
        label='Cleared '+a.slot;
      }else{
        const def=item(a.item);
        check(!def.caseOnly,'Choose cars in the Garage');
        check(def.slot!=='character','Choose characters in the Character menu');
        check(def.slot!=='key','Use the key in the lift at The Schefller');
        check(available(a.item,ctx) && s.owned.includes(a.item),'Equip owned items only');
        check(!a.slot || a.slot===def.slot,'Incompatible slot');
        s.equipped[def.slot]=a.item;
        label='Equipped '+def.name;
      }
      break;
    }
    default:throw new Error('Unsupported request');
  }
  return commit(current,s,ctx,a.id,signature,label,cents,draw,a.type==='payment'?a.product:undefined);
}

// Trusted migrations only. Never dispatch these operations from a player RPC.
export function reconcile(current:Ledger,ctx:Context,legacy:string[]=[],retired:string[]=[]){
  const s=draft(current);
  for(const id of retired){
    check(item(id).kind==='project','Cannot retire a case or paid entitlement');
    if(!s.retired.includes(id))s.retired.push(id);
  }
  for(const id of new Set([...retired,...legacy])){
    item(id);
    if(s.projects[id]){
      s.milestones+=s.projects[id].applied;
      delete s.projects[id];
    }
    if(s.pinned===id)s.pinned='';
    if(legacy.includes(id))grant(s,id);
  }
  if(s.owned.includes('aurora_wrap') && s.owned.includes('aurora_shift_set'))grant(s,'oc_vespera');
  // A Tempesta owned before it moved to cases (legacy) ends the old counter: an old case can't hand it over again.
  if(s.owned.includes(TEMPESTA.item) && s.tempestaMisses)s.tempestaMisses=0;
  if(s.owned.length===current.owned.length && s.retired.length===current.retired.length)return current;
  return commit(current,s,ctx,'migration/'+current.revision,'migration','Cosmetics reconciled');
}

// Call only after verifying the provider notification and account binding.
// Revocation can arrive before confirmation. Preserve that tombstone. If
// another debit could have consumed any attributable funds, do not silently
// substitute unrelated earnings, confiscate a roll or create a negative wallet.
export function reconcileRefund(current:Ledger,ctx:Context,id:string):Ledger {
  check(ctx.verified && typeof id==='string' && id.trim() && id.length<=200,'Verified transaction ID required');
  if(current.refunds.some(r=>r.id===id))return current;
  const s=draft(current);
  const index=s.history.findIndex(h=>h.id===id);
  const paid=s.history[index];
  const receipt='refund/'+id;
  check(!s.history.some(h=>h.id===receipt),'Refund key collision');
  function flag(status:'pending'|'review',reason:string){
    s.refunds.push({id,status,reason});
    return commit(current,s,ctx,receipt,'refund',reason);
  }
  if(!paid)return flag('pending','Revoked before delivery');
  const product=PRODUCTS.find(x=>x.id===paid.product);
  check(product && paid.cents>0,'Not a purchase');
  const later=s.history.slice(index+1);
  const removed=[...paid.grants];
  let earned=paid.earned;
  if(product.kind==='pass'){
    for(const level of PASS){
      if(!s.owned.includes(level.premium.id) || removed.includes(level.premium.id))continue;
      removed.push(level.premium.id);
      earned+=level.gems;
    }
  }
  if(product.kind==='club'){
    // Adjacent paid periods can share a wrap or cover the same Pacific day.
    if(s.history.some(h=>h!==paid && h.product===product.id))
      return flag('review','Review overlapping Club periods');
    earned+=later.filter(h=>h.label==='Club daily sign-in').reduce((n,h)=>n+h.earned,0);
  }
  if(product.kind==='starter' && !s.cases.some(c=>c.source==='starter' && c.id===id))
    return flag('review','Review opened starter reward');
  if(s.earned<earned || s.purchased<paid.purchased ||
    later.some(h=>earned>0 && h.earned<0 || paid.purchased>0 && h.purchased<0))
    return flag('review','Review previously spent balance');
  if(product.kind==='starter'){
    s.starter=false;
    s.cases=s.cases.filter(c=>c.source!=='starter'||c.id!==id);
  }
  if(product.kind==='pass')s.seasons[SEASON].premium=false;
  if(product.kind==='club'){s.clubRenew=false;s.clubUntil=0;}
  s.gems-=earned+paid.purchased;
  s.earned-=earned;
  s.purchased-=paid.purchased;
  s.owned=s.owned.filter(key=>!removed.includes(key));
  for(const slot of Object.keys(s.equipped))if(removed.includes(s.equipped[slot]))delete s.equipped[slot];
  s.refunds.push({id,status:'reversed',reason:'Provider reversal'});
  return commit(current,s,ctx,receipt,'refund',product.name+' reversed',-paid.cents,undefined,undefined,removed);
}
