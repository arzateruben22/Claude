export const meta = {
 "name": "sunday-parked-car-hd",
 "description": "Sunday's list: the parked car smooth and HD in the free look too (build, two reviews, repair, last check)",
 "phases": [
  {
   "title": "Build"
  },
  {
   "title": "Review"
  },
  {
   "title": "Repair"
  },
  {
   "title": "Final check"
  }
 ]
};
const J={"key": "parked", "folder": "glass", "branch": "claude/parked-hd-2026-12-27", "port": 5303, "build": "This is the hardest picture job of the list: understand the Retro pass first, then choose the structure with small measured prototypes (a mask the pass leaves alone; the car drawn apart at a finer resolution with the scene's depth; more samples while you stand still) before you build one of them properly.", "lenses": [{"id": "eye", "port": 20, "lens": "You are the owner, who asked for 'smooth' and 'ultra hd when parked'. From their angle and five others, near, far and touching, standing and walking, day, dusk and night, at Diamond Boulevard and Vega & Vinnie's, in the free Retro look at 393 x 739 and 3x: the white Hypercar, the Rovente (doors up and down), the Vespera, one plain car, a dark and a bright paint. Crop at full size: bands, dither, jagged or shimmering edges, black glass, halos, the car floating or glued on, people or posts wrongly behind or in front, wrong light at night, the asphalt's blotches. Compare with the car in the Garage. Then Ultra: is anything worse?"}, {"id": "cost", "port": 21, "lens": "Find what it costs and what it breaks: frame time in the lot's views (v116 against this, same views, several runs each way round), memory (venue-memory at both), shaders compiled during a walk (no-new-programs), the standing-still refinement stopping when nothing changes, resizing, turning the phone, quality changes, context loss, Retro on and off, the drive's return, other pages that use the same pass. Review the code. Run getout-doors for the step out of the car."}]};

const F='/home/user/Claude/.claude/worktrees/'+J.folder+'/top-speed-ultra';
const BRIEF='/home/user/Claude/top-speed-ultra/owner-refs/briefs/sunday-tasks-2026-12-27.md';
const SCRATCH='/tmp/claude-0/s/578810119474/scratchpad/sun/'+J.key;
const BASE=`Project OC ("OC Ultra") is a phone-first first-person driving game with places you walk around in (TypeScript, three.js, React, one single-file build). Its owner is waiting for this list and judges by what they see on their iPhone.
Read ${BRIEF} first: all of "Rules for every agent", then "Job \`${J.key}\`" (the owner's words, what was found, what is wanted, the proof). It binds you. Skim the other jobs' headings so you don't collide with them.
Your folder: ${F} (branch ${J.branch}, already checked out, node_modules linked). Your scratch folder: ${SCRATCH}. Everything heavy goes through /tmp/claude-0/s/578810119474/scratchpad/bin/slot (three shared lanes for eight jobs: keep a lane only a few minutes at a time, make each page load answer many questions, and read code or write while a run waits). Start long commands in the background and carry on.
Helpers worth knowing: control/gfx/freeway-pass4/scripts/lib.mjs (opens the built game), tests/film-lib.mjs, tests/*-shoot.mjs, and the hooks window.__game and window.__onfoot. PROJECT_OC_TECHNICAL_NOTES.md explains the code; PROJECT_OC_PROGRESS.md is huge: search it, never read it whole.`;
const REPORT={type:'object',additionalProperties:false,required:['done','commit','summary','owner','checks','pictures','choices','risks'],properties:{
  done:{type:'boolean',description:'everything the job asks for is in, committed and pushed'},
  commit:{type:'string',description:'the short hash pushed to the branch'},
  summary:{type:'string',description:'what changed, how it works and why, with the measured numbers: written for the project log'},
  owner:{type:'string',description:'two or three plain sentences for the owner, who does not code: what they will see'},
  checks:{type:'array',items:{type:'object',additionalProperties:false,required:['name','result'],properties:{name:{type:'string'},result:{type:'string',description:'passed n/n, or the failing lines, and whether v116 fails it too'}}}},
  pictures:{type:'array',items:{type:'string'},description:'absolute paths of the pictures or sounds that prove it'},
  choices:{type:'array',items:{type:'string'},description:'choices you made that the owner may want otherwise'},
  risks:{type:'array',items:{type:'string'},description:'what is unproven, left over, or could go wrong on a real iPhone'}}};
const REVIEW={type:'object',additionalProperties:false,required:['verdict','findings','checked'],properties:{
  verdict:{type:'string',enum:['good','repair']},
  findings:{type:'array',items:{type:'object',additionalProperties:false,required:['severity','what','where','evidence','fix'],properties:{severity:{type:'string',enum:['must','should','nice'],description:'must: the owner would see it as wrong, or a rule, a crash, a regression; should: clearly better fixed now; nice: optional'},what:{type:'string'},where:{type:'string'},evidence:{type:'string',description:'what you ran or saw: numbers, a picture path, a line'},fix:{type:'string'}}}},
  checked:{type:'array',items:{type:'string'},description:'what you verified yourself and how'}}};
const say=(x)=>JSON.stringify(x,null,1);
const A=(typeof args==='object'&&args)||{};   // {report}: the builder's report, to start at the reviews; {direction}: the decided design, to start at the build
let direction=A.direction?`\n\nThe design is decided. Follow it; where the real game forces a change, keep its intent:\n${A.direction}`:'';
if(J.designs&&!A.report&&!A.direction){
  phase('Design');
  const D={type:'object',additionalProperties:false,required:['name','idea','pictures','how','weak'],properties:{name:{type:'string'},idea:{type:'string'},pictures:{type:'array',items:{type:'string'}},how:{type:'string',description:'how it would be built in the game: components, states, motion'},weak:{type:'string',description:'its weakest point'}}};
  const made=(await parallel(J.designs.map((d,i)=>()=>agent(`${BASE}

You are one of three designers working apart. Design, don't build: no change in the repo. Your direction: ${d.lens}
Look at the game first: run it from your folder (npx vite --port ${J.port+30+i} --strictPort), photograph the screens you redesign at 393 x 739 (3x) and take its real CSS tokens, fonts, icons, badge art and car pictures for your mock-ups. Then make static HTML mock-ups in ${SCRATCH}/designs/${d.id}/ (one file a screen, inline styles, the game's own fonts and pictures) and photograph them at 393 x 739, 3x, as PNG: ${J.screens}
Every fact and every state in the brief must have its place. Iterate until a demanding eye would call it beautiful and instantly clear: look at each picture with the Read tool, name its three weakest points, fix them, at least twice. Avoid the usual generated look (random gradients, glow on everything, identical rounded boxes, tiny grey text). Return the picture paths and how it would be built.`,{label:`design:${d.id}`,phase:'Design',schema:D,model:'opus',effort:'xhigh'})))).filter(Boolean);
  log(`${made.length} designs made; one judge picks`);
  const pick=await agent(`${BASE}

You are the art director. Three designers worked apart on this job; look at every one of their pictures with the Read tool, at full size, as the owner would on their phone, then decide. Judge: is it beautiful and does it belong to this game (neon look B: near-black glass, cyan to magenta, Apple-simple); is every piece of information there and quicker to take in than today; is it easy to move around; does it hold for every car, colour and state; can it be built in about an hour without heavy pictures.
Pick one as the base and take the best parts of the others. Write the final direction to ${SCRATCH}/designs/direction.md: each screen from top to bottom, every state, the measures (type sizes, spacing, colours as tokens), the badge rule, the motion, the words to use, and what to leave out. Return that text whole, and which pictures the builder should look at. No change in the repo.
The designs:
${say(made)}`,{label:'design:judge',phase:'Design',model:'opus',effort:'xhigh'});
  direction=`\n\nThe design is decided. Follow it (and ${SCRATCH}/designs/direction.md, with the pictures it names); where the real game forces a change, keep its intent:\n${pick}`;
}
phase('Build');
const built=A.report??await agent(`${BASE}

You build this job, whole, from cause to proof. ${J.build}${direction}

How to work: reproduce or photograph the state of today first (v116), so that before and after are the same view. Find the real cause or the right structure before you write. Keep the change as small as the wish allows and in the code's own style; no dead code, no half-finished switch. Write the test the brief names and see it fail on v116 and pass on yours. Look at your own pictures critically with the Read tool and go round again until you would show them to the owner without a word of excuse.
At the end: npx tsc --noEmit -p . is clean (compare with v116's own count if it isn't), npm run build done in your folder so that reviewers can open dist/top-speed-ultra.html (leave it there), the tests the brief lists run, everything committed and pushed to ${J.branch}. Return the report.`,{label:`build:${J.key}`,phase:'Build',schema:REPORT,model:'opus',effort:'xhigh'});
if(!built)return {job:J.key,failed:'the builder did not finish'};
let last=built, open=[];
const lens=(l,extra,ph,lab)=>agent(`${BASE}

You are a reviewer with fresh eyes, and you did not build this. Assume it is wrong somewhere and find where. ${l.lens}
Read only: change nothing in ${F}, don't rebuild its dist; run your own dev server from it on port ${J.port+l.port} or open its dist/top-speed-ultra.html, and compare with v116. Look at real pictures with the Read tool. Prove each finding by something you ran, saw or can point to; leave out guesses and matters of taste that the owner wouldn't notice. An empty list is a fine answer when you have really tried.
What the builder says (check it, don't trust it):
${say(last)}${extra}`,{label:`${lab}:${l.id}`,phase:ph,schema:REVIEW,model:'opus',effort:'high'});
phase('Review');
const first=(await parallel(J.lenses.map((l)=>()=>lens(l,'','Review','review')))).filter(Boolean);
open=first.flatMap((r)=>r.findings).filter((f)=>f.severity!=='nice');
const nice=first.flatMap((r)=>r.findings).filter((f)=>f.severity==='nice');
log(`${J.key}: ${open.length} things to repair, ${nice.length} optional`);
let round=0, final=null;
while(open.length&&round<2){
  round++;
  const fixed=await agent(`${BASE}

The job is built, and reviewers found the points below. Repair them all (the optional ones where they are quick and safe). Check each claim yourself first: if one is wrong, say why with evidence instead of changing the code. Keep what already works. Then run tsc, npm run build (leave dist for the last check), the job's tests, look at new pictures, commit and push to ${J.branch}. Return the whole report again, brought up to date (it replaces the old one).
The report so far:
${say(last)}
To repair:
${say(open)}
Optional:
${say(round===1?nice:[])}`,{label:`repair:${J.key}${round>1?' '+round:''}`,phase:'Repair',schema:REPORT,model:'opus',effort:'xhigh'});
  if(!fixed)break;
  last=fixed;
  final=await lens({id:J.key,port:60+round,lens:`This is the last check before the owner gets it. Go through each repaired point below and see for yourself that it is gone; then try the job once more as the owner would, on a phone's size, in Retro by day; then run the tests the brief names for this job on the built game and report their real numbers. Only things that still must be fixed are 'must' or 'should'.`},`\nThe points that were to be repaired:\n${say(open)}`,'Final check','final');
  open=(final?.findings??[]).filter((f)=>f.severity==='must'||(round===1&&f.severity==='should'));
}
return {job:J.key,branch:J.branch,report:last,reviews:first.map((r)=>({verdict:r.verdict,checked:r.checked})),final,stillOpen:open,rounds:round};
