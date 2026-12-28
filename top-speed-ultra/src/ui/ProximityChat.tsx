// Proximity chat (early), step 1: the controls in Free Drive (owner-refs/briefs/proximity-chat-local-2026-12-06.md).
// A lazy chunk with src/net/: App.tsx loads it only when owner mode and Settings > Testing > "Proximity chat (early)"
// are both on and a Free Drive is running. Off by default; labelled as a test; ordinary players never see it.
//
// A chat button and a one-line box (T or Enter on a keyboard), the last few lines, a nearby list (name, distance,
// mute, block, report), a mic button (hold to talk on a phone, V on a keyboard: V is look back otherwise, and stays so
// while voice is off), mute all voices, your name, the filter's strictness. Its look is the chat boxes' clear glass
// (chatGlass.css, the cg- classes; owner, 2026-12-21), its places and the parts only it has are proximityChat.css; both are
// put on the page by this chunk when it mounts.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent, PointerEvent as RPointerEvent } from 'react';
import type { Game } from '../game/Game';
import type { Settings } from '../game/settings';
import { ChatSession, LABEL } from '../net/chat';
import type { ChatView } from '../net/chat';
import { mask, sanitise, FILTER_DEFAULT, MAX_LEN } from '../net/filter';
import { RADII, voiceGain, feet } from '../net/proximity';
import glassCss from './chatGlass.css?inline';
import css from './proximityChat.css?raw';

let styled = false;
function useStyle() {
  useEffect(() => {
    if (styled) return;
    styled = true;
    const st = document.createElement('style'); st.dataset.chat = 'proximity'; st.textContent = glassCss + '\n' + css; document.head.appendChild(st);
  }, []);
}

export interface ProximityChatProps { game: Game; settings: Settings; visible: boolean; coarse: boolean }

export default function ProximityChat({ game, settings, visible, coarse }: ProximityChatProps) {
  useStyle();
  const host = useRef<HTMLDivElement>(null);
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const [chat, setChat] = useState<ChatSession | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const s = new ChatSession(game as unknown as ConstructorParameters<typeof ChatSession>[0], () => settingsRef.current, host.current);
    s.start();
    setChat(s);
    // the suite's hooks (tests/regression.mjs, group chat)
    const w = window as unknown as { __tsuChat?: unknown };
    w.__tsuChat = {
      session: s, state: () => s.state(), send: (t: string) => s.send(t), mute: (id: string, on = true) => s.mute(id, on), block: (id: string, on = true) => s.block(id, on),
      report: (id: string) => s.report(id), setLevel: (n: number) => s.setLevel(n), setHandle: (h: string) => s.setHandle(h), voiceOn: (on = true) => s.voiceOn(on), talk: (on: boolean) => s.talk(on),
      muteAll: (on: boolean) => s.setMuteAll(on), measure: (ms: number) => s.voice.measure(ms), filter: mask, sanitise, radii: RADII, gain: voiceGain, label: LABEL,
    };
    return () => { s.dispose(); setChat(null); if (w.__tsuChat && (w.__tsuChat as { session: unknown }).session === s) delete w.__tsuChat; };
  }, [game]);
  return (
    <div className="pchat">
      <div className="pc-host" ref={host} />
      {chat && <Dock chat={chat} visible={visible} coarse={coarse} />}
    </div>
  );
}

function Dock({ chat, visible, coarse }: { chat: ChatSession; visible: boolean; coarse: boolean }) {
  const v: ChatView = useSyncExternalStore((f) => chat.subscribe(f), () => chat.view());
  const [open, setOpen] = useState(false);          // the one-line box
  const [panel, setPanel] = useState(false);        // nearby, voice, name, filter
  // on a phone the dock starts folded to one small button, off the road (owner, 2026-12-07: "collapse it to a small
  // button by default on phones"); a tap unfolds it, Hide folds it again. The button counts lines that came in folded.
  const [folded, setFolded] = useState(coarse);
  const seenKey = useRef<unknown>(null);
  const [draft, setDraft] = useState('');
  const [nameDraft, setNameDraft] = useState(v.handle);
  const [nameNote, setNameNote] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);

  // T or Enter opens the box (not while typing elsewhere or pressing a button); V talks while voice is on
  useEffect(() => {
    if (!visible) return;
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"]');
    const down = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if ((e.code === 'KeyT' || (e.code === 'Enter' && !(e.target instanceof HTMLElement && e.target.closest('button, a')))) && !e.repeat) {
        e.preventDefault(); e.stopPropagation(); setFolded(false); setOpen(true); requestAnimationFrame(() => box.current?.focus({ preventScroll: true }));
        return;
      }
      if (e.code === 'KeyV' && chat.voice.on) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) chat.talk(true); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'KeyV' && chat.voice.on) { e.stopPropagation(); chat.talk(false); } };
    const blur = () => chat.talk(false);
    // (capture on the window: ahead of the game's own keys, so V talks instead of looking back while voice is on)
    addEventListener('keydown', down, true); addEventListener('keyup', up, true); addEventListener('blur', blur);
    return () => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); removeEventListener('blur', blur); chat.talk(false); };
  }, [chat, visible]);
  useEffect(() => { if (!visible) { setOpen(false); chat.talk(false); } }, [visible, chat]);
  useEffect(() => { setNameDraft(v.handle); }, [v.handle]);
  // the dock sits under the HUD's top-left cluster (the desktop's stats column, the phone's plate, its icons and tape):
  // measured twice a second, since the HUD changes with navigation, the layout and the window
  const dock = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!visible) return;
    let last = -1;
    const place = () => {
      const d = dock.current; if (!d) return;
      const r = d.getBoundingClientRect();
      let top = 0;
      for (const el of document.querySelectorAll<HTMLElement>('.hud-tl, .hud-plate, .tbar, .venue-prompt, .corner, .hud-tape')) {
        if (el.closest('.pchat')) continue;
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height || b.top > innerHeight * 0.4 || b.right <= r.left || b.left >= r.right) continue;
        top = Math.max(top, b.bottom);
      }
      top = Math.round(top);
      if (top !== last) { last = top; d.style.setProperty('--pc-top', `${top}px`); }
    };
    place();
    const i = window.setInterval(place, 500);
    return () => clearInterval(i);
  }, [visible]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) { setOpen(false); box.current?.blur(); return; }
    if (chat.send(draft) === '') setDraft('');
  };
  const left = MAX_LEN - sanitise(draft).text.length;
  const noticeOn = !!v.notice && now - v.noticeAt < 6000;
  const hold = (on: boolean) => (e: RPointerEvent) => { if (!v.voice.on) return; e.preventDefault(); chat.talk(on); };
  if (!visible) return null;
  const lastKey = v.log.length ? v.log[v.log.length - 1].key : null;
  if (!folded) seenKey.current = lastKey;
  const seenAt = v.log.findIndex((l) => l.key === seenKey.current);
  const unread = folded ? v.log.slice(seenAt + 1).filter((l) => !l.mine).length : 0;
  const unfold = () => { setFolded(false); seenKey.current = lastKey; };
  if (folded) return (
    <section ref={dock} className={'pc-dock pc-folded' + (coarse ? ' pc-coarse' : '')} aria-label="Proximity chat (early)">
      <div className="pc-bar">
        <button type="button" className="pc-btn cg-key chat" aria-expanded="false" onClick={unfold} aria-label={`Chat (early)${unread ? `, ${unread} new` : ''}. Open`}>
          Chat{unread > 0 && <i className="pc-new">{unread > 9 ? '9+' : unread}</i>}
        </button>
        {v.voice.on && (
          <button type="button" className={'pc-btn cg-key mic' + (v.voice.talking ? ' talking' : '')} aria-pressed={v.voice.talking}
            onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)} onPointerLeave={hold(false)} onContextMenu={(e) => e.preventDefault()}>
            {v.voice.talking ? 'Talking' : 'Talk'}
          </button>
        )}
      </div>
    </section>
  );
  return (
    <section ref={dock} className={'pc-dock cg-chat cg-glass' + (coarse ? ' pc-coarse' : '')} aria-label="Proximity chat (early)" data-open={open || panel ? '1' : undefined}>
      <p className="pc-test cg-chat-test"><b className="cg-name">Proximity chat · early</b> {LABEL}</p>
      {v.problem && <p className="pc-notice warn" role="alert">{v.problem}</p>}
      {/* (the last three lines; sideways the last two: proximityChat.css) */}
      <ol className="pc-lines cg-msgs" aria-live="polite" aria-label="Chat lines">
        {v.log.slice(-3).map((l) => (
          <li key={l.key} className={'cg-msg' + (l.mine ? ' mine' : '')}><b className="cg-name">{l.mine ? 'You' : l.handle}</b> <span className="cg-line">{l.text}</span></li>
        ))}
      </ol>
      {open && (
        <form className="pc-box cg-chat-box" onSubmit={submit}>
          <input ref={box} className="cg-field" value={draft} maxLength={MAX_LEN + 40} onChange={(e) => setDraft(e.target.value)} enterKeyHint="send" autoComplete="off" spellCheck
            placeholder={v.near.length ? 'Say something to players near you' : 'Nobody near you yet'} aria-label="Message to players near you"
            onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); e.currentTarget.blur(); } }} />
          <small className="pc-left cg-count" aria-hidden="true">{left}</small>
          <button type="submit" className="pc-btn cg-send send">Send</button>
        </form>
      )}
      {noticeOn && <p className="pc-notice" role="status">{v.notice}</p>}
      <div className="pc-bar cg-quick">
        <button type="button" className={'pc-btn cg-btn ghost chat' + (open ? ' on' : '')} aria-expanded={open} onClick={() => { setOpen((o) => !o); if (!open) requestAnimationFrame(() => box.current?.focus({ preventScroll: true })); }}>
          Chat{!coarse && <kbd>T</kbd>}
        </button>
        {v.voice.on ? (
          <button type="button" className={'pc-btn cg-btn mic ' + (v.voice.talking ? 'primary talking' : 'ghost')} aria-pressed={v.voice.talking}
            onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerCancel={hold(false)} onPointerLeave={hold(false)} onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); chat.talk(true); } }} onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') chat.talk(false); }}>
            {v.voice.talking ? 'Talking' : 'Hold to talk'}{!coarse && <kbd>V</kbd>}
          </button>
        ) : (
          <button type="button" className="pc-btn cg-btn ghost mic" disabled={v.voice.asking} onClick={() => void chat.voiceOn(true)}>{v.voice.asking ? 'Asking…' : 'Voice off'}</button>
        )}
        <button type="button" className={'pc-btn cg-btn ghost people' + (panel ? ' on' : '')} aria-expanded={panel} onClick={() => setPanel((p) => !p)}>
          Nearby <i>{v.near.length}</i>
        </button>
        {coarse && <button type="button" className="pc-btn cg-btn ghost hide" onClick={() => { setOpen(false); setPanel(false); setFolded(true); }}>Hide</button>}
      </div>
      {panel && (
        <div className="pc-panel">
          <h3>Nearby <small>within {feet(RADII.text)} · voice within {feet(RADII.voice)}</small></h3>
          {v.near.length === 0 && <p className="pc-empty">Nobody near you. Open this page in another tab or window on this device and start Free Drive there.</p>}
          <ul className="pc-near">
            {v.near.map((n) => (
              <li key={n.id} className={(n.talking && !n.muted ? 'talking' : '') + (n.muted ? ' muted' : '')}>
                <span className="pc-who"><b>{n.handle}</b><small>{feet(n.d)}{n.voice ? (n.d <= RADII.voice ? ' · voice' : ' · voice (too far)') : ''}</small></span>
                <button type="button" className="pc-mini cg-btn ghost" aria-pressed={n.muted} onClick={() => chat.mute(n.id, !n.muted)}>{n.muted ? 'Unmute' : 'Mute'}</button>
                <button type="button" className="pc-mini cg-btn ghost" onClick={() => chat.block(n.id, true)}>Block</button>
                <button type="button" className="pc-mini cg-btn ghost" onClick={() => chat.report(n.id)}>Report</button>
              </li>
            ))}
          </ul>
          {v.blocked.length > 0 && (
            <ul className="pc-near blocked" aria-label="Blocked">
              {v.blocked.map((b) => <li key={b.id}><span className="pc-who"><b>{b.handle}</b><small>blocked</small></span><button type="button" className="pc-mini cg-btn ghost" onClick={() => chat.block(b.id, false)}>Unblock</button></li>)}
            </ul>
          )}
          <div className="pc-row">
            <span>Voice <small>{v.voice.on ? `on · push-to-talk · ${v.voice.count} connected` : 'off · asks for the microphone when turned on'}</small></span>
            <button type="button" className="pc-mini cg-btn ghost" aria-pressed={v.voice.on} disabled={v.voice.asking} onClick={() => void chat.voiceOn(!v.voice.on)}>{v.voice.on ? 'Turn off' : 'Turn on'}</button>
            <button type="button" className="pc-mini cg-btn ghost" aria-pressed={v.muteAll} onClick={() => chat.setMuteAll(!v.muteAll)}>{v.muteAll ? 'Unmute all' : 'Mute all'}</button>
          </div>
          <form className="pc-row" onSubmit={(e) => { e.preventDefault(); setNameNote(chat.setHandle(nameDraft)); }}>
            <label htmlFor="pc-name">Your name</label>
            <input id="pc-name" className="cg-field" value={nameDraft} maxLength={16} onChange={(e) => setNameDraft(e.target.value)} autoComplete="off" />
            <button type="submit" className="pc-mini cg-btn ghost">Save</button>
            {nameNote && <small className="pc-warn" role="status">{nameNote}</small>}
          </form>
          <div className="pc-row">
            <label htmlFor="pc-level">Filter <small>{v.level} of 10{v.level === FILTER_DEFAULT ? ' (default)' : ''}</small></label>
            <input id="pc-level" type="range" min={1} max={10} step={1} value={v.level} onChange={(e) => chat.setLevel(Number(e.target.value))} aria-valuetext={`${v.level} of 10`} />
          </div>
          <p className="pc-fine">Off unless turned on here · push-to-talk only · nothing recorded · links and contact details removed · mute hides a player's text and voice · block works both ways · reports stay on this device. {LABEL}</p>
        </div>
      )}
    </section>
  );
}
