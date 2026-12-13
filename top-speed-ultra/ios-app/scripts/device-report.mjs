// node ios-app/scripts/device-report.mjs <Xcode console text file>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const heat = ['nominal', 'fair', 'serious', 'critical'];
const quantile = (a, q) => {
  const values = a.filter(n => Number.isFinite(n) && n > 0).sort((l, r) => l - r);
  return values.length ? values[Math.ceil(q * values.length) - 1] : null;
};

function summarize(rows) {
  const start = rows[0], end = rows.at(-1);
  const wasUnplugged = rows.every(r => r.unplugged === true);
  const canMeasure = wasUnplugged && !start.simulator && rows.length > 1 &&
    [start, end].every(r => Number.isInteger(r.battery) && r.battery >= 0 && r.battery <= 100);
  const bytes = quantile(rows.map(r => r.hostBytes), 1);
  const states = rows.map(r => r.thermal).filter(n => Number.isInteger(n) && heat[n]);
  const driving = new Map();
  let missing = 0;
  for (const {event, game} of rows) {
    if (event !== 'sample') continue;
    if (!game) { missing++; continue; }
    if (!['freeway','city'].includes(game.scene) || !['pursuit','free'].includes(game.mode) ||
        !['retro','low','medium','high','ultra'].includes(game.quality)) continue;
    const key = [game.scene, game.mode, game.quality].join(' ');
    if (!driving.has(key)) driving.set(key, []);
    driving.get(key).push(game);
  }
  return {
    simulator: !!start.simulator, complete: end.event === 'stop', seconds: Math.round(end.seconds),
    missingGameSamples: missing, peakHostMiB: bytes ? Math.round(bytes / 104857.6) / 10 : null,
    peakThermalState: states.length ? heat[Math.max(...states)] : null,
    lowPowerObserved: rows.some(r => r.lowPower), unplugged: wasUnplugged,
    batteryDropPoints: canMeasure ? start.battery - end.battery : null,
    drives: Array.from(driving, ([scene, samples]) => ({
      scene, samples: samples.length, medianFps: quantile(samples.map(s => s.fps), 0.5),
      medianFrameMs: quantile(samples.map(s => s.frameMs), 0.5),
      p95FrameMs: quantile(samples.map(s => s.frameMs), 0.95),
      medianWorkMs: quantile(samples.map(s => s.workMs), 0.5),
    })),
  };
}

export function report(text) {
  const runs = [];
  let rows;
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf('OC_DEVICE ');
    if (idx === -1) continue;
    const row = JSON.parse(line.slice(idx + 'OC_DEVICE '.length));
    if (!['start','sample','stop'].includes(row?.event) || !Number.isFinite(row.seconds) || row.seconds < 0) {
      throw Error('Invalid device sample');
    }
    if (row.event === 'start') {
      rows = [];
      runs.push(rows);
    }
    if (!rows || (rows.length && rows.at(-1).seconds > row.seconds)) throw Error('Missing or out-of-order session start');
    rows.push(row);
    if (row.event === 'stop') rows = null;
  }
  if (!runs.length) throw Error('No OC_DEVICE sessions found');
  return runs.map(summarize);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('Supply the Xcode console text file');
  console.log(JSON.stringify(report(readFileSync(process.argv[2], 'utf8')), null, 2));
}
