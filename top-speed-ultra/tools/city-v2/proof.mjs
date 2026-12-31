// From top-speed-ultra, with Node 24 and ImageMagick 7:
//   node tools/city-v2/proof.mjs --before    # QA sheets, also while a run is in progress
//   node tools/city-v2/proof.mjs --after
//   node tools/city-v2/proof.mjs --picks=review.json
// review.json is a human choice of one capture stem per camera in {best: [...12], weakest: [...5], other: [...7]}.
// Each entry is the stem or {"name":"harbor-01-golden-ultra-wide","note":"..."}. No automatic image scoring.
// Override --before-dir=, --after-dir= and --out=. Original captures and sidecars are always read-only.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const evidence = join(root, 'tests/out/city-v2');
export const cameras = ['harbor', 'diamond'].flatMap(area =>
  Array.from({length:12}, (_, i) => area + '-' + String(i + 1).padStart(2, '0')));
const variants = ['noon','golden','night','wet'].flatMap(light =>
  ['ultra','retro'].flatMap(quality => ['wide','tall'].map(size => [light, quality, size].join('-'))));
export const expected = cameras.flatMap(id => variants.map(v => id + '-' + v));

// Check the actual screenshots, not just the rows. An interrupted write must never count as a capture.
function verifyPng(file, wide) {
  const png = readFileSync(file);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
  assert.equal(png.toString('ascii',12,16), 'IHDR', file);
  assert.equal(png.readUInt32BE(16), wide ? 2556 : 1179, file + ' width');
  assert.equal(png.readUInt32BE(20), wide ? 1179 : 2556, file + ' height');
  let image = false;
  for (let p = 8; p + 12 <= png.length;) {
    const end = p + 8 + png.readUInt32BE(p), type = png.toString('ascii', p+4, p+8);
    assert(end + 4 <= png.length && crc32(png.subarray(p+4,end)) === png.readUInt32BE(end), file + ' invalid ' + type);
    if (type === 'IDAT') image = true;
    if (type === 'IEND' && image && end + 4 === png.length) return;
    p = end + 4;
  }
  throw Error(file + ' incomplete PNG');
}

export function sameView(a, b) {
  assert.equal(a.cam, b.cam, b.name + ' camera');
  for (const key of ['x','z','heading']) {
    // Coordinates are metres, headings radians. Permit only rounding when serialising a parked car.
    assert(Math.abs(a[key] - b[key]) <= (key === 'heading' ? 0.001 : 0.01),
      b.name + ' mismatched ' + key + ' (' + a[key] + ' versus ' + b[key] + ')');
  }
}

export function captures(dir, preview = false) {
  const rows = new Map(), missing = [];
  for (const name of expected) {
    const file = join(dir, name + '.png'), meta = join(dir, name + '.json');
    if (!existsSync(file) || !existsSync(meta)) { missing.push(name); continue; }
    const row = JSON.parse(readFileSync(meta, 'utf8'));
    assert.equal(row.name, name, meta);
    assert(!row.error && !row.errors?.length, name + ' error in recording');
    verifyPng(file, name.endsWith('-wide'));
    rows.set(name, row);
  }
  if ((!preview && missing.length) || !rows.size)
    throw Error(dir + ' missing ' + missing.length + '/' + expected.length + ' frames, starting with ' + missing.slice(0,3).join(', '));
  return rows;
}

function magick(args) {
  const result = spawnSync('magick', ['-limit', 'thread', '1', ...args], {stdio:'inherit'});
  if (result.error) throw result.error;
  assert.equal(result.status, 0, 'magick failed for ' + args.at(-1));
}

// Scale only contact sheets. Each full-size published diptych is the two untouched pixel arrays concatenated.
function sheet(inputs, out, columns, width) {
  const args = [];
  for (let i = 0; i < inputs.length; i += columns) {
    args.push('(');
    for (const file of inputs.slice(i, i+columns))
      args.push('(', file, '-thumbnail', width+'x', '-bordercolor', '#10151e', '-border', '3', ')');
    args.push('+append', ')');
  }
  magick([...args, '-background', '#10151e', '-append', '-sampling-factor', '4:4:4', '-quality', '93', out]);
}

function contacts(phase, dir, out) {
  const rows = captures(dir, true), md = ['# ' + phase + ' camera proof', '',
    rows.size + ' of ' + expected.length + ' captures. Thumbnails are in reading order. Each name links to its full frame.', ''];
  mkdirSync(out, {recursive:true});
  for (const area of ['harbor','diamond']) for (const v of variants) {
    const names = cameras.filter(id => id.startsWith(area)).map(id => id+'-'+v).filter(name => rows.has(name));
    if (!names.length) continue;
    const label = area + '-' + v, wide = v.endsWith('wide');
    const files = names.map(name => join(dir, name+'.png'));
    sheet(files, join(out,label+'.jpg'), wide ? 2 : 4, wide ? 820 : 350);
    md.push('## ' + label, '', '![' + label + '](' + label + '.jpg)', '',
      files.map(file=>'[' + basename(file,'.png').split('-').slice(0,2).join('-') + '](' + encodeURI(relative(out,file)) + ')').join(' · '), '');
  }
  writeFileSync(join(out,'README.md'), md.join('\n'));
  console.log(phase, rows.size + '/' + expected.length, 'preview only', out);
}

function pairs(before, after, out, picks) {
  const a = captures(before), b = captures(after);
  for (const name of expected) sameView(a.get(name),b.get(name));
  const seen = new Set(), selection = [];
  for (const [rank,n] of [['best',12],['weakest',5],['other',7]]) {
    assert.equal(picks[rank]?.length,n,rank + ' selection count');
    for (const pick of picks[rank]) {
      const {name,note} = typeof pick === 'string' ? {name:pick} : pick;
      assert(a.has(name), 'unknown selection ' + name);
      const id = name.split('-').slice(0,2).join('-');
      assert(!seen.has(id), 'duplicate camera ' + id);
      seen.add(id);
      selection.push({rank,name,note});
    }
  }
  assert.equal(seen.size,cameras.length);
  mkdirSync(out,{recursive:true});
  const md = ['# Harbor and Diamond', '', 'Before on the left. After on the right. The full PNG pairs retain the original pixels.',
    'Ultra graphics sold separately. Diamond Boulevard is fictional.', ''];
  const thumbs = [];
  for (const {rank,name,note} of selection) {
    const file = rank+'-'+name+'.png', path = join(out,file);
    magick([join(before,name+'.png'),join(after,name+'.png'),'+append','-define','png:compression-level=3',path]);
    thumbs.push(path);
    md.push('- ['+rank+' · '+name+']('+file+')'+(note ? ' '+note : ''));
  }
  // Fixed-height thumbnails keep mixed portrait and landscape comparisons legible in reading order.
  magick([...thumbs.flatMap(file=>['(',file,'-thumbnail','1300x340','-background','#10151e','-gravity','center','-extent','1306x346',')']),
    '-append','-sampling-factor','4:4:4','-quality','93',join(out,'overview.jpg')]);
  md.push('', '![All 24 cameras in order](overview.jpg)', '');
  writeFileSync(join(out,'README.md'),md.join('\n'));
  writeFileSync(join(out,'review.json'), JSON.stringify(picks,null,2)+'\n');
  console.log('Wrote',selection.length,'lossless pairs to',out);
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1] ?? '')) {
  const str = {type:'string'}, flag = {type:'boolean'};
  const {values:v} = parseArgs({ options: {before:flag, after:flag, picks:str, out:str, 'before-dir':str, 'after-dir':str} });
  assert.equal([v.before,v.after,v.picks].filter(Boolean).length,1,'Choose --before, --after or --picks=review.json');
  const before = resolve(v['before-dir'] ?? join(evidence,'before')), after = resolve(v['after-dir'] ?? join(evidence,'after'));
  const phase = v.before ? 'before' : 'after';
  const out = resolve(v.out ?? (v.picks ? join(root,'docs/city-v2/before-after') : join(evidence,'proof',phase)));
  assert(out !== before && out !== after, 'Use a separate output directory');
  if (v.picks) pairs(before,after,out,JSON.parse(readFileSync(v.picks,'utf8')));
  else contacts(phase, v.before ? before : after, out);
}
