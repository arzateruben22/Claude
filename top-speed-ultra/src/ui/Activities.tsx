import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import type { Game } from '../game/Game';
import { ACTIVITY_ROUTES, type ActivityRoute } from '../game/anaheim/ActivityRoutes';
import { activityReward, type ActivityView } from '../game/anaheim/Activities';
import { Ico } from './Icons';
import './activities.css';

function clock(seconds: number) {
  const ms = Math.round(seconds * 1000);
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
}
const distance = (m: number) => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km';
const kinds = {
  sprint: { icon: 'focus', label: 'Timed run' },
  delivery: { icon: 'road', label: 'Delivery' },
  photo: { icon: 'camera', label: 'Photo spot' },
} as const;

export function ActivityChooser({ game, onStart, onTag, onBack }: {
  game: Game; onStart: (id: string) => void; onTag?: () => void; onBack: () => void;
}) {
  // Cops & Robbers: from right here on an Anaheim street, else it lands on the Platinum Triangle's streets
  const here = game.tagHere;
  return <>
    <h2>Anaheim activities</h2>
    <p className="fine">Pick a route to line up at its start. Follow the green marker and stop at the last one for deliveries and photos.</p>
    <div className="activity-list">
      {onTag && <button type="button" className="activity-tag" data-activity-tag onClick={onTag}>
        <Ico name="focus" />
        <span>
          <small>Cops &amp; Robbers · vs the computer · 90 s</small>
          <b>{here ? 'Cops & Robbers here' : 'Cops & Robbers'}</b>
          <span>Got the bag? Run. No bag? Splash them till it pops.</span>
        </span>
        <span className="activity-pay">+40<small>credits</small></span>
      </button>}
      {ACTIVITY_ROUTES.map((route) => {
        const kind = kinds[route.kind];
        const best = route.kind === 'sprint' ? game.activityBest(route.id) : null;
        return <button type="button" data-activity={route.id} key={route.id} onClick={() => onStart(route.id)}>
          <Ico name={kind.icon} />
          <span>
            <small>{kind.label} · {distance(route.metres)}</small>
            <b>{route.name}</b>
            <span>{route.points[0].label} → {route.points[route.points.length - 1].label}</span>
            {best != null && <span>Local best · {clock(best)}</span>}
          </span>
          <span className="activity-pay">+{activityReward(route)}<small>credits</small></span>
        </button>;
      })}
    </div>
    <p className="fine">Times stay on this device. Unleashed cars have a separate board.</p>
    <button type="button" className="btn" onClick={onBack}>Back to starts</button>
  </>;
}

/** an outing's result in words, for the message line of the drive (App.tsx): it was a card over the road until 2026-12-27 */
export function resultLine(view: ActivityView) {
  const sprint = view.route.kind === 'sprint';
  return [sprint ? 'Sprint finished' : view.route.kind === 'photo' ? 'Photo taken' : 'Car delivered',
    ...(sprint ? [clock(view.elapsed), view.board === 'Unranked' ? 'Unranked run' : view.record ? 'New local best' : view.best ? 'Local best ' + clock(view.best) : 'Time not saved'] : []),
    '+' + (view.reward || 0) + ' credits',
    ...(sprint && view.waited > 0 ? ['Red lights ' + (view.waited < .1 ? '<0.1' : view.waited.toFixed(1)) + ' s excluded'] : [])].join(' · ');
}
// what is left on screen: its two keys, where the guide was
function Result({ view, retry, exit, say }: { view: ActivityView; retry: () => void; exit: () => void; say?: (text: string) => void }) {
  useEffect(() => { say?.(resultLine(view)); }, []);
  return <section className="activity-result" aria-label={view.route.name}>
    <div className="activity-actions">
      <button type="button" onClick={retry}>Try again</button>
      <button type="button" onClick={exit}>Keep driving</button>
    </div>
  </section>;
}

// Use the existing HUD's ten updates per second. Timing and guide changes
// update this small component alone, leaving the menu and pedals untouched.
export type ActivityHandle = { update: (v: ActivityView | ActivityRoute | null) => void };
export const ActivityHUD = forwardRef<ActivityHandle, { game: Game; say?: (text: string) => void }>(
  function ActivityHUD({ game, say }, ref) {
    const [v, set] = useState(() => game.activity ?? game.nearbyActivity);
    const [saving, setSaving] = useState(false);
    useImperativeHandle(ref, () => ({ update: set }), []);
    if (!v) return null;
    if (!('phase' in v)) return <div className="activity-guide">
      <button type="button" className="activity-shutter" data-nearby-activity={v.id}
        onClick={() => { if (game.joinActivity(v.id)) set(game.activity); }}>
        <Ico name={kinds[v.kind].icon} />Start · {v.name}
      </button>
    </div>;
    const exit = () => { game.exitActivity(); set(null); };
    if (v.phase === 'complete') return <Result view={v} say={say} retry={() => { game.retryActivity(); set(game.activity); }} exit={exit} />;
    const ready = v.phase === 'ready', final = v.index === v.route.points.length - 1;
    const sprint = v.route.kind === 'sprint';
    const action = v.phase === 'return' ? (v.metres < 14 ? 'Stop facing the start' : 'Back to start')
      : final ? sprint ? 'Finish' : v.metres <= 55 ? 'Stop' : v.route.kind === 'photo' ? 'Photo' : 'Deliver'
      : v.index + '/' + (v.route.points.length - 1);
    const shoot = async () => {
      setSaving(true);
      try { await game.activityPhoto(); }
      catch { /* Keep the shutter available for a retry. */ }
      finally { setSaving(false); set(game.activity); }
    };
    return <div className="activity-guide" data-phase={v.phase} role="group" aria-label={v.route.name}>
      {v.phase === 'photo' ? <button type="button" className="activity-shutter" onClick={shoot} disabled={saving}>
        <Ico name="camera" />Take photo
      </button> : <>
        {ready ? <Ico name={kinds[v.route.kind].icon} /> :
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" style={{ transform: 'rotate(' + v.turn + 'rad)' }}>
            <path d="M12 1 22 22 12 17 2 22Z" fill="currentColor" />
          </svg>}
        <span className="activity-next">
          <b>{ready ? 'Gas to start' : distance(v.metres)}
            {sprint && !ready && <time>{clock(v.elapsed).slice(0, -2)}</time>}
          </b>
          <span>{ready ? v.route.name : v.waiting ? 'Red light · Timer paused' : <>{action} · {v.target}</>}</span>
        </span>
      </>}
      <button type="button" className="activity-cancel" aria-label="Cancel activity" onClick={exit}>×</button>
    </div>;
  }
);
