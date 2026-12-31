// node tools/city-v2/survey.mjs, or --check for a read-only rebuild.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {buildings,district,roadRows} from './survey-source.mjs';
import {roadSurvey} from './survey-roads.mjs';
import {runtime} from './survey-runtime.mjs';
import {compare,report} from './survey-report.mjs';
import {frontages,overlay} from './survey-overlay.mjs';

const roads=roadRows(), detail=district();
const {lots,inventory}=buildings(roads,detail);
const survey={attribution:'Overture Maps Foundation 2026-09-23.1 + 2026-11-18.0, OpenStreetMap contributors, TomTom and Microsoft ML Buildings (ODbL 1.0), Esri Community Maps (CC BY 4.0), USGS 3DEP. See docs/city-v2/SOURCES.md.',
  lots,...roadSurvey(roads,detail)};
const out=(name,text)=>{
  const path=new URL('../../'+name,import.meta.url);
  if (process.argv.includes('--check')) assert.equal(readFileSync(path,'utf8'),text,'Survey drift in '+name);
  else {
    mkdirSync(new URL('.',path),{recursive:true});
    writeFileSync(path,text);
  }
};
const json=JSON.stringify(survey)+'\n';
assert(Buffer.byteLength(json)<400000,'Review data size');
out('src/data/anaheim/harbor-v2.json',json);
const c=compare(survey,roads,inventory,detail,await runtime());
assert(c.kerbs.ramps.every(q=>Number.isFinite(q.error)),'Candidate ramp mesh missing. Integrate HarborCorners before generating candidate overlays.');
out('docs/city-v2/SURVEY.md',report(c));
out('docs/city-v2/overlay/harbor.svg',overlay(c));
out('docs/city-v2/overlay/orangewood.svg',overlay(c,true));
out('docs/city-v2/overlay/frontages.svg',frontages(c));
console.log('Harbor / W Orangewood:',survey.roads.length,'links,',inventory.length,'source rings,',lots.length,'shipping lots,',Buffer.byteLength(json),'bytes');
