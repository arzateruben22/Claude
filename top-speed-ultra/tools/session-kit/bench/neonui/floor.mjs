import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const postcss = createRequire(process.cwd() + '/package.json')('postcss');
const files = ['src/ui/styles.css','src/ui/progress.css','src/ui/founders.css','src/ui/activities.css','src/ui/club.css','src/ui/pursuitResult.css','src/ui/wardrobe.css','src/ultra/atelier.css','src/ultra/cloud.css','src/ultra/profilePanel.css','src/ultra/ranks.css','src/ultra/rewards.css','src/ultra/showcase.css'];
const no = /hud|corner|tbar|tbtn|touch|tlabel|tcap|venue|radial|\.rm-|radio|\.rc-|perf|bench|navc|\.nav-|dest|pintro|loading|\.ls-|foot-|chat|lockup|brand|oc-|\.shield|notice|toast|\.t-|\.mp-|\.mode|tile-ico|\.net|heat|\.dock|m-aside|menu-aside|\.wm-|\.wmap|\.worldmap|\.gps|pad|pedal|\.sc-|showcase|\.bm-row|\.ach-pop|\.act-hud|activity-hud|\.cue|\.spd|\.speed|@/;
const small = new Set(), caps = new Set();
for (const f of files) postcss.parse(readFileSync(f, 'utf8')).walkRules((r) => {
  if (r.parent.type === 'atrule' && /keyframes/.test(r.parent.name)) return;
  let sz = null, up = false, ls = 0;
  r.walkDecls((d) => { const m = d.prop === 'font-size' ? /^([\d.]+)px/.exec(d.value) : d.prop === 'font' ? /(?:^|\s)([\d.]+)px/.exec(d.value) : null; if (m) sz = +m[1]; if (d.prop === 'text-transform' && d.value === 'uppercase') up = true; });
  for (const s of r.selectors) { if (no.test(s) || /^:root|^html/.test(s) && !/themed/.test(s)) continue; if (sz !== null && sz < 12) small.add(s); if (up) caps.add(s); }
});
console.log('SMALL', small.size, '\n' + [...small].join(', ')); console.log('CAPS', caps.size, '\n' + [...caps].join(', '));
import { writeFileSync } from 'node:fs';
const pre = (s) => /^\.(store|pause-ov|overlay)\b/.test(s) ? `html:root ${s}` : `html:root .overlay ${s}`;
const eyebrow = /^(\.eyebrow|\.sect|\.pg h3|\.panel h3|\.fc-head h4|\.style-view \.style-h|\.ur small|section\.pg\.hyper\.pgx h3|\.pause-ov \.panel\.paused \.eyebrow|\.fp-perks-h|\.credits \.field > b|\.club h3|\.store \.store-founder-when|\.store \.store-fpack \.fp-when)$/;
const skip = /^(\.word|\.who-main \.name)$/;
const wrap = (l) => l.join(',\n');
const c = [...caps].filter((s) => !skip.test(s) && !eyebrow.test(s));
writeFileSync('src/ui/menu/skin-type.css', `/* The menu's type floor and case (look B): nothing under 12 px, and sentence case with no wide tracking except the small
   eyebrows. Made from the older stylesheets' own selectors by control/ui/menus-neon-1/type-floor.mjs (postcss): one
   list of what was under 12 px, one of what was in capitals. HUD, touch controls and the chat boxes are not in it. */
${wrap([...small].map(pre))} { font-size: 12px; }
${wrap(c.map(pre))} { text-transform: none; letter-spacing: 0; }
${wrap([...caps].filter((s) => eyebrow.test(s)).map(pre))} { letter-spacing: 0.14em; }
`);
