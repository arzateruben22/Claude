// The owner's page: how many are online, how close to the ceiling, what the month is heading for. Counts only. The key is
// typed in, kept in the page's memory and gone when the tab closes.
const HTML = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>OC Ultra online</title>
<style>
:root{color-scheme:dark}
body{margin:0;background:#0a1220;color:#eef4fb;font:16px/1.5 system-ui,sans-serif}
main{max-width:620px;margin:auto;padding:24px max(16px,env(safe-area-inset-right)) 48px max(16px,env(safe-area-inset-left))}
h1{font-size:22px;margin:0 0 16px}
label{display:block;margin-bottom:6px}
input,button{font:inherit;min-height:44px;border-radius:10px;border:1px solid #57708c;background:#13203a;color:inherit;padding:0 14px;box-sizing:border-box}
input{width:100%;margin-bottom:10px}
button{cursor:pointer;background:#9be6ff;color:#06121f;font-weight:600;border-color:#9be6ff}
:focus-visible{outline:3px solid #ffd27a;outline-offset:2px}
.now{font-size:40px;font-weight:700;line-height:1.1;margin:0}
dl{display:grid;grid-template-columns:1fr auto;gap:8px 16px;margin:20px 0;border-top:1px solid #2b3d57;padding-top:16px}
dt{color:#b9c8da}dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.say{border-left:3px solid #ffd27a;padding-left:12px}
.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:6px 4px;border-bottom:1px solid #2b3d57}th:first-child,td:first-child{text-align:left;white-space:nowrap}td{white-space:nowrap}th{color:#b9c8da;font-weight:500}
</style>
<main><h1>OC Ultra online</h1>
<form id="f"><label for="k">Counts key</label><input id="k" type="password" autocomplete="off" required><button>Show the counts</button></form>
<p id="say" role="status"></p><div id="out" hidden></div></main>
<script>
const $=id=>document.getElementById(id);let key='',timer;
const row=(a,b)=>{const t=document.createElement('dt'),d=document.createElement('dd');t.textContent=a;d.textContent=b;return[t,d]};
const steps={off:'Off: nobody',owner:"The owner's list",testers:'Invited testers',everyone:'Everyone 13+ who is signed in'};
const day=d=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const usd=n=>'$'+n.toFixed(2);
async function show(){
  let r;try{r=await fetch('/drive/counts.json',{headers:{Authorization:'Bearer '+key},cache:'no-store'})}catch{$('say').textContent='No connection. Trying again in a minute.';return}
  if(!r.ok){clearInterval(timer);$('f').hidden=false;$('out').hidden=true;$('say').textContent=r.status===401?'That key is not right.':r.status===429?'Too many tries. Wait a minute.':'The room server did not answer. Try again.';return}
  const c=await r.json(),out=$('out');$('f').hidden=true;$('say').textContent='';out.hidden=false;out.replaceChildren();
  const now=document.createElement('p');now.className='now';now.textContent=c.players+(c.players===1?' player':' players')+' online';
  const dl=document.createElement('dl');
  dl.append(...[['Room for',c.cap+' at once'],['Seats held now',c.seats],['Rooms driving now',c.rooms],['Most at once today',c.today.peak],
    ['Joined today',c.today.joins],['Turned away today because online was full',c.today.full],['Turned away today for another reason',c.today.refused],['Errors today',c.today.errors],
    ['Who may join',c.on?steps[c.step]:'Stopped'],['This month so far, about',usd(c.monthUsd.soFar)],['A month at this pace, about',usd(c.monthUsd.atThisPace)],
    ['The most a month costs with every seat full day and night, about',usd(c.monthUsd.fullAllMonth)]].flatMap(x=>row(...x)));
  out.append(now,dl);
  if(c.goBigger){const p=document.createElement('p');p.className='say';p.textContent='Time to raise the ceiling: it was over 70% full on three days this week, or players were turned away two days running.';out.append(p)}
  const box=document.createElement('div'),t=document.createElement('table');box.className='wide';box.tabIndex=0;box.setAttribute('role','region');box.setAttribute('aria-label','The last two weeks');
  const line=(tag,v)=>{const tr=document.createElement('tr');for(const x of v){const e=document.createElement(tag);e.textContent=x;tr.append(e)}return tr};
  t.append(line('th',['Day','Most at once','Joined','Full','Errors']),...c.days.map(d=>line('td',[day(d.day),d.peak+' of '+d.cap,d.joins,d.full,d.errors])));box.append(t);const h=document.createElement('p');h.textContent='The last two weeks. Full: players turned away because online was full.';out.append(h,box)}
$('f').onsubmit=e=>{e.preventDefault();key=$('k').value.trim();$('k').value='';clearInterval(timer);timer=setInterval(show,60000);show()};
</script></html>`;

export const countsPage = () => new Response(HTML, { headers: {
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
} });
