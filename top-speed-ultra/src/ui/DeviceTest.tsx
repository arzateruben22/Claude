// The allocation counter must be in place before the first WebGL context is created.
// One-shot reload also removes instrumentation on exit, including in offline WebKit.
import { useEffect, useRef, useState } from 'react';
import { gpuMemInit, type GpuEstimate } from '../game/render/gpu-memory.mjs';
import { DriveSoak, ROUTE } from '../game/DriveSoak';
import { ownerAllowed, type Settings } from '../game/settings';
import { DRIVE_TOOL } from '../platform';
import type { Game } from '../game/Game';
import './device-test.css';

const KEY = 'tsu.soak.once';
export function prepareDeviceTest() {
  if (!DRIVE_TOOL || !ownerAllowed()) return false;            // (a key left over in this tab does nothing on a player's page)
  try {
    if (!sessionStorage.getItem(KEY)) return false;
    sessionStorage.removeItem(KEY);
    gpuMemInit();
    return true;
  } catch { return false; }
}

export function DeviceTestAccess() {
  const count = useRef(0);
  const [shown, show] = useState(false);
  const [error, setError] = useState(false);
  return <>
    <label className="soak-activator" onClick={() => { if (++count.current >= 5) show(true); }}>Graphics</label>
    {shown && <div className="soak-start">
      <p>Reload for a 10-minute automatic drive with estimated WebGL memory tracking. Keep this screen awake.</p>
      <button type="button" onClick={() => {
        try { sessionStorage.setItem(KEY, '1'); location.reload(); } catch { setError(true); }
      }}>Start device test</button>
      {error && <p role="alert">Enable session storage to run the test.</p>}
    </div>}
  </>;
}

export async function beginDeviceTest(g: Game, s: Settings) {
  const run = new DriveSoak([s.quality, s.time, s.weather, innerWidth + '×' + innerHeight,
    'DPR ' + devicePixelRatio, new Date().toISOString()].join(' · '));
  g.deviceRun = run;
  await g.start('free', ROUTE, null, { explicitStart: true });
  g.beginMeasurement();
}

export function DeviceTest({ game }: { game: Game }) {
  const run = game.deviceRun!;
  const [label, refresh] = useState('');
  const [report, finish] = useState('');
  const text = useRef<HTMLTextAreaElement>(null);
  const [copy, setCopy] = useState('Copy report');
  useEffect(() => {
    const gpu = (window as Window & { __gpuMem?: GpuEstimate }).__gpuMem;
    function update() {
      run.memory = gpu?.snap();
      if (run.done) {
        finish(run.report());
        clearInterval(id);
        return;
      }
      const p = game.perf;
      const secs = Math.floor(run.elapsed / 1000);
      refresh(Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + ' / 10:00 · ' +
        p.frameMs + ' ms · ' + p.calls + ' calls\n' + (run.memory ?
          'WebGL est. ' + run.memory.total + ' MB · peak ' + run.memory.peak : 'WebGL estimate unavailable'));
    }
    const id = setInterval(update, 500);
    const interrupt = () => { if (document.hidden) run.stop('Drive left the foreground'); };
    document.addEventListener('visibilitychange', interrupt);
    update();
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', interrupt); };
  }, [game, run]);
  const copyReport = async () => {
    try { await navigator.clipboard.writeText(report); setCopy('Copied'); }
    catch {
      text.current?.focus(); text.current?.select();
      setCopy('Use Copy on selected text');
    }
  };
  return report ? <section role="dialog" aria-label="Device test report" className="soak-report">
    <strong>{run.complete ? '10-minute drive complete' : 'Drive interrupted'}</strong>
    <span>{run.hint}</span>
    <textarea aria-label="Device test summary" ref={text} readOnly value={report} />
    <button type="button" onClick={copyReport}>{copy}</button>
    <button type="button" onClick={() => location.reload()}>Exit and reload</button>
  </section> : <section className="soak-meter" aria-label="Device test">
    <div>{label}<br/>Heat hint at 10 min · frame drift</div>
    <button type="button" onClick={() => run.stop('Stopped by user')}>Stop</button>
  </section>;
}
