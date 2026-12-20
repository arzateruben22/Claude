# Liquid-glass helix carousel (pasted from 21st.dev)

**What the owner said:** If we can incorporate this effect onto the feed

**What it became in Spot Me:** Became "This week's PRs" on the Feed (`js/helix.js`, `.hx-*` CSS): real PR cards on the CSS 3D path, no stock photos or WebGL.

The app is vanilla JS with no React, shadcn, Tailwind or TypeScript, so it was ported, not installed. The original prompt and code follow, word for word, for reference.

---

You are given a task to integrate an existing React component in the codebase

The codebase should support:
- shadcn project structure  
- Tailwind CSS
- Typescript

If it doesn't, provide instructions on how to setup project via shadcn CLI, install Tailwind or Typescript.

Determine the default path for components and styles. 
If default path for components is not /components/ui, provide instructions on why it's important to create this folder
Copy-paste this component to /components/ui folder:
```tsx
liquid-glass-helix-carousel.tsx
"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";

export type DeckPhoto = {
  src: string;
  title: string;
  alt: string;
  credit?: string;
  creditUrl?: string;
};

export type GalleryDeck = {
  label: string;
  images: readonly DeckPhoto[];
};

export type LiquidGlassHelixCarouselProps = {
  galleries: readonly GalleryDeck[];
  title?: string;
  /** Total tour cycle duration in seconds, before the faster browse-mode landing. */
  duration?: number;
  className?: string;
  style?: CSSProperties;
};

type Session = { index: number; intent: "scroll" | "tour"; phase: "open" | "handoff" };

function DeckCover({ gallery }: { gallery: GalleryDeck }) {
  return <span className="lghelix-deck-stack" aria-hidden="true">
    {gallery.images.slice(0, 4).map((photo, i) =>
      <span key={photo.src} className="lghelix-deck-print" style={{ "--sheet": i, zIndex: 4 - i } as CSSProperties}>
        <img src={photo.src} alt="" draggable={false} decoding="async" />
      </span>
    )}
  </span>;
}

export function LiquidGlassHelixCarousel({
  galleries, title = "Helix galleries", duration = 20, className, style,
}: LiquidGlassHelixCarouselProps) {
  const decks = useMemo(() => galleries.filter(gallery => gallery.images.length > 0), [galleries]);
  const [session, setSession] = useState< Session | null>(null);
  const deck = session?.phase === "open" ? decks[session.index] : undefined;
  const root = useRef< HTMLElement>(null);
  const view = useRef< HTMLDivElement>(null);
  const table = useRef< HTMLDivElement>(null);
  const choices = useRef<(HTMLButtonElement | null)[]>([]);
  const restoreFocus = useRef< number | null>(null);
  const focusPlayer = useRef(true);
  const releasedDeck = useRef< number | null>(null);
  const quietUntil = useRef(0);
  const heading = useId();

  function start(index: number, intent: Session["intent"]) {
    if (!decks[index]) return;
    releasedDeck.current = null;
    restoreFocus.current = null;
    focusPlayer.current = true;
    const scroller = table.current;
    if (scroller) {
      scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) * index / Math.max(1, decks.length - 1);
    }
    setSession({index, intent, phase: "open"});
  }
  useDeckOpener(root, index => start(index, "scroll"), releasedDeck, quietUntil, decks.length > 0);

  function close(finished: boolean) {
    if (!session) return;
    const ownedFocus = Boolean(root.current?.contains(document.activeElement));
    if (finished && session.phase === "open" && session.index + 1 < decks.length) {
      focusPlayer.current = ownedFocus;
      if (ownedFocus) restoreFocus.current = session.index + 1;
      setSession({...session, phase: "handoff"});
      return;
    }
    releasedDeck.current = session.index;
    quietUntil.current = 0;
    if (ownedFocus) restoreFocus.current = session.index;
    setSession(null);
  }

  // Show the landed deck, then travel down the real scroll surface to the next pile.
  useLayoutEffect(() => {
    if (session?.phase !== "handoff" || !table.current) return;
    const scroller = table.current;
    const next = session.index + 1;
    if (!decks[next]) { setSession(null); return; }
    const from = scroller.scrollTop;
    const to = (scroller.scrollHeight - scroller.clientHeight) * next / Math.max(1, decks.length - 1);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let frame = 0;
    const travel = (now: number) => {
      const elapsed = now - began;
      const t = reduce ? 1 : Math.max(0, Math.min(1, (elapsed - 160) / 520));
      scroller.scrollTop = from + (to - from) * t * t * (3 - 2 * t);
      if (elapsed >= (reduce ? 140 : 820)) {
        setSession({index: next, intent: session.intent, phase: "open"});
      } else frame = requestAnimationFrame(travel);
    };
    frame = requestAnimationFrame(travel);
    return () => cancelAnimationFrame(frame);
  }, [session, decks]);

  useLayoutEffect(() => {
    if (deck && focusPlayer.current) {
      const player = view.current?.querySelector< HTMLElement>('[aria-roledescription="carousel"]');
      if (player) {
        player.tabIndex = -1;
        player.focus({ preventScroll: true });
      }
    } else if (restoreFocus.current !== null) {
      choices.current[restoreFocus.current]?.focus({ preventScroll: true });
      restoreFocus.current = null;
    }
  }, [session, deck]);

  if (!decks.length) return null;
  return <section ref={root} className={["lghelix-deck-pair", className].filter(Boolean).join(" ")} style={style} data-style="helix" data-sequence={session?.phase ?? "idle"}
    aria-label={title}
    onKeyDown={event => {
      if (session && event.key === "Escape") {
        event.preventDefault();
        close(false);
      }
    }}>
    <style>{deckStyles}</style>
    {deck && session &&
        <div key={session.index} ref={view} className="lghelix-deck-view">
          <LiquidGlassHelixPlayer duration={duration} images={deck.images} label={deck.label} side={session.index % 2 === 0 ? "left" : "right"}
            presentation="browse" autoPlay={session.intent === "tour"} wheelNavigation closeAtEnd onComplete={() => close(true)} />
          <button className="lghelix-deck-back" type="button" onClick={() => close(false)}>
            <span aria-hidden="true">←</span> Back to decks
          </button>
        </div>}
    <div ref={table} className="lghelix-deck-scroll" aria-hidden={deck ? true : undefined}>
        <div className="lghelix-deck-table">
          <header className="lghelix-deck-heading">
            <h1 id={heading}>{title}</h1>
            <p><span className="lghelix-deck-wheel-hint">Scroll over a deck to explore, or click to play.</span>
              <span className="lghelix-deck-touch-hint">Swipe a deck to explore, or tap to play.</span></p>
          </header>
          <div className="lghelix-deck-choices" role="group" aria-labelledby={heading}>
            {decks.map((gallery, i) =>
              <button key={gallery.label} ref={node => { choices.current[i] = node; }} className="lghelix-deck-choice"
                type="button" data-deck-index={i} aria-label={`Open ${gallery.label}, ${gallery.images.length} photos`}
                onPointerLeave={() => { if (releasedDeck.current === i) releasedDeck.current = null; }}
                onClick={() => start(i, "tour")}>
                <DeckCover gallery={gallery} />
                <span className="lghelix-deck-legend">
                  <span className="lghelix-deck-name">{gallery.label}</span>
                  <span className="lghelix-deck-detail">{gallery.images.length} {gallery.images.length === 1 ? "photo" : "photos"}</span>
                  <span className="lghelix-deck-open" aria-hidden="true">↗</span>
                </span>
              </button>
            )}
          </div>
        </div>
    </div>
  </section>;
}

export type LiquidGlassHelixPlayerProps = {
  images: readonly DeckPhoto[];
  label?: string;
  autoPlay?: boolean;
  /** Quickly opens a visible spiral. Manual browsing holds it between gestures. */
  presentation?: "cycle" | "browse";
  duration?: number;
  /** Position of the resting deck, before lift and after landing. */
  side?: "left" | "right";
  wheelNavigation?: boolean;
  /** A forward step beyond the last image lands the deck instead of wrapping. */
  closeAtEnd?: boolean;
  onComplete?: () => void;
};

type Mode = "ready" | "playing" | "paused" | "complete";
type Controls = { step: (direction: number) => void; toggle: () => void };
const wrap = (n: number, m: number) => ((n % m) + m) % m;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function sequence(time: number, count: number, base: number): HelixPose {
  const steps = Math.max(0, Math.min(1, (time - .23) / .57)) * count;
  const whole = Math.floor(steps);
  return {
    lift: smooth(.035, .14, time) * (1 - smooth(.91, .985, time)),
    open: smooth(.13, .23, time) * (1 - smooth(.80, .92, time)),
    position: base + whole + smooth(.05, .95, steps - whole),
  };
}

function Icon({ name }: {name: "up" | "down" | "play" | "pause" | "replay"}) {
  const paths = { up:"m6 14 6-6 6 6", down:"m6 10 6 6 6-6", play:"m8 5 11 7-11 7Z",
    pause:"M8 5v14M16 5v14", replay:"M4 10a8 8 0 1 1 1.3 7M4 4v6h6" };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
    strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function LiquidGlassHelixPlayer(props: LiquidGlassHelixPlayerProps) {
  if (!props.images.length) return null;
  return <HelixPlayer key={props.images.length} {...props}/>;
}

function HelixPlayer({
  images, label = "Glass Helix", autoPlay = true, duration = 20,
  side = "right", wheelNavigation = false, closeAtEnd = false, presentation = "cycle", onComplete,
}: LiquidGlassHelixPlayerProps) {
  const count = images.length;
  const name = useId();
  const root = useRef< HTMLElement>(null);
  const scene = useRef< HTMLDivElement>(null);
  const canvas = useRef< HTMLCanvasElement>(null);
  const fallback = useRef< HTMLDivElement>(null);
  const actions = useRef< Controls | null>(null);
  const complete = useRef(onComplete);
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState< Mode>("ready");

  useEffect(() => { complete.current = onComplete; }, [onComplete]);
  useCarouselWheel(scene, wheelNavigation && count > 1, direction => actions.current?.step(direction));

  useEffect(() => {
    const element = root.current!, stage = scene.current!, surface = canvas.current!, sheets = fallback.current!;
    const cards = Array.from(sheets.children) as HTMLElement[];
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const browse = presentation === "browse" && count > 1;
    let animate = !media.matches && count > 1;
    let playback: Mode = autoPlay && (animate || browse) ? "playing" : "ready";
    let opening = browse && animate, openingElapsed = 0, holdSeconds = 0;
    let time = 0, origin = 0, activeIndex = 0, width = 0, height = 0;
    const initialSpread = browse && !animate ? 1 : 0;
    let pose: HelixPose = { position: 0, lift: initialSpread, open: initialSpread };
    let target: number | null = null;
    let pointer: {
      id: number; startY: number; startX: number; value: number; moved: boolean;
      lastPhoto: number; pastEnd: boolean;
    } | null = null;
    let manualLanding: {from: HelixPose; to: number} | null = null;
    let visible = false, disposed = false, gpu = false, frameId = 0, lastTick = 0;
    let staticTimer: number | undefined;
    const seconds = Number.isFinite(duration) && duration > 0 ? duration : 20;
    const hand = side === "left" ? -1 : 1;
    let renderer: ReturnType< typeof openHelixRenderer> = null;
    setActive(0);

    function changeMode(next: Mode) {
      playback = next;
      setMode(next);
      element.dataset.mode = next;
    }
    changeMode(playback);

    function render() {
      const index = wrap(Math.round(pose.position), count);
      if (index !== activeIndex) { activeIndex = index; setActive(index); }
      const staticPhoto = !animate && !browse;
      const drawGpu = !staticPhoto && gpu;
      surface.hidden = !drawGpu;
      sheets.hidden = drawGpu;
      element.dataset.phase = staticPhoto ? "Still" : pose.open > .995 ? "Orbiting" :
        pose.lift < .002 ? "Resting" : time > .8 && target === null ? "Landing" : "Separating";
      element.dataset.progress = time.toFixed(4);
      element.style.setProperty("--lghelix-lift", String(pose.lift));
      if (drawGpu) { renderer?.draw(pose, width, height, hand, browse); return; }
      // The CSS fallback retains the spiral, depth ordering and native <img>
      // loading if GPU textures are unsupported or a host image disallows CORS.
      const {sheetWidth: cardWidth, turn, pitch} = helixGeometry(width, height, browse);
      sheets.style.setProperty("--lghelix-width", cardWidth + "px");
      cards.forEach((card, i) => {
        if (staticPhoto) {
          card.style.transform = "translate(-50%, -50%)";
          card.style.opacity = String(Number(i === index));
          return;
        }
        const slot = wrap(i - pose.position + count / 2, count) - count / 2;
        const angle = slot * turn, depth = Math.cos(angle);
        const rank = wrap(i - index, count);
        const x = (1-pose.open) * (1-pose.lift) * width * .13 * hand + pose.open * Math.sin(angle) * cardWidth * .68;
        const pitchY = browse ? .64 * pitch * 3.9 / (4.9 - depth) : .38;
        const y = (1-pose.open) * ((1-pose.lift) * height * .22 + rank*1.3) - pose.open * slot * cardWidth * pitchY;
        card.style.transform = `translate(-50%, -50%) translate(${x}px,${y}px) rotateX(${(1-pose.lift)*67}deg) rotateY(${Math.sin(angle)*pose.open*63}deg) scale(${.85 + pose.open * depth * .12})`;
        card.style.zIndex = String(1000 + Math.round(depth*800*pose.open) - rank);
        const outside = browse && count === 2 ? 1.65 : Math.min(2.7, count/2);
        const fadeFrom = browse ? Math.max(.52, outside - .85) : .52;
        card.style.opacity = String(1 - pose.open * smooth(fadeFrom, outside, Math.abs(slot)));
      });
    }
    function wake() {
      if (disposed || !visible || document.hidden) return;
      if (browse && !animate && playback === "playing") {
        // The explicit tour still advances with reduced motion; the camera never moves.
        if (staticTimer === undefined) {
          staticTimer = window.setTimeout(() => {
            staticTimer = undefined;
            const index = Math.round(pose.position);
            if (index >= count - 1) { landAt(index); return; }
            pose = {position:index + 1, lift:1, open:1};
            render(); wake();
          }, Math.max(850, seconds * 570 / count));
        }
      } else if (!frameId) frameId = requestAnimationFrame(tick);
    }
    function tick(now: number) {
      frameId = 0;
      const dt = lastTick ? Math.min(.09, (now-lastTick)/1000) : 0;
      lastTick = now;
      let landed = false;
      if (opening) {
        openingElapsed += dt;
        pose.lift = smooth(0, .28, openingElapsed);
        pose.open = smooth(.07, .52, openingElapsed);
        if (openingElapsed >= .52) { opening = false; time = .23; holdSeconds = .9; }
      } else if (playback === "playing" && animate) {
        const advance = Math.max(0, dt - holdSeconds);
        holdSeconds = Math.max(0, holdSeconds - dt);
        const speed = browse && time >= .80 ? .20 / .75 : 1 / seconds;
        time = Math.min(1, time + advance * speed);
        const travel = browse ? Math.max(0, count - 1 - wrap(origin, count)) : count;
        pose = sequence(time, travel, origin);
        if (manualLanding) {
          const {from, to} = manualLanding;
          pose.position = from.position + (to - from.position) * smooth(.80, .92, time);
          pose.lift *= from.lift;
          pose.open *= from.open;
        }
        if (time === 1) { changeMode("complete"); landed = true; }
      } else if (target !== null) {
        const weight = animate ? 1 - Math.exp(-dt*14) : 1;
        pose.position += (target - pose.position) * weight;
        pose.open += (1 - pose.open) * weight;
        pose.lift += (1 - pose.lift) * weight;
        if (Math.abs(target - pose.position) < .0005 && pose.open > .999) {
          pose = {position:target, lift:1, open:1};
          if (!pointer?.moved) target = null;
        }
      }
      render();
      if (landed) complete.current?.();
      if (opening || playback === "playing" || target !== null) wake();
      else lastTick = 0;
    }
    function stopFrame() {
      cancelAnimationFrame(frameId);
      clearTimeout(staticTimer); staticTimer = undefined;
      frameId = 0; lastTick = 0;
    }
    function go(value: number) {
      opening = false; holdSeconds = 0;
      if (browse && closeAtEnd) value = Math.max(0, Math.min(count - 1, value));
      manualLanding = null;
      changeMode("paused");
      target = value;
      time = .23;
      if (!animate) { stopFrame(); pose = {position:Math.round(value),lift:1,open:1}; target = null; render(); }
      else wake();
    }
    function landAt(value: number) {
      opening = false; holdSeconds = 0;
      target = null;
      pointer = null;
      manualLanding = {from: {...pose}, to: value};
      time = .80;
      if (animate) { changeMode("playing"); wake(); return; }
      stopFrame();
      time = 1;
      pose = {position:value, lift:0, open:0};
      changeMode("complete");
      render();
      complete.current?.();
    }
    actions.current = {
      step(direction) {
        if (manualLanding && playback !== "complete") return;
        if (closeAtEnd && direction > 0 && playback === "complete") return;
        const current = Math.round(target ?? pose.position);
        if (closeAtEnd && direction > 0 && wrap(current,count) === count - 1) landAt(current);
        else go(current + direction);
      },
      toggle() {
        if (playback === "playing") { changeMode("paused"); stopFrame(); if (opening) wake(); return; }
        if (browse && !animate) {
          if (playback === "complete") {
            manualLanding = null;
            pose = {position:0, lift:1, open:1}; render();
          }
          changeMode("playing"); wake(); return;
        }
        if (!animate) animate = count > 1;
        if (browse && playback !== "complete" && !manualLanding && (opening || pose.open > .999 && (time <= .23 || target !== null))) {
          origin = pose.position; time = .23;
        } else if (playback !== "paused" || time === 1) {
          manualLanding = null;
          time = 0; origin = 0; pose = sequence(0, count, 0);
          opening = browse; openingElapsed = 0;
        } else if (target !== null || (pose.open > .999 && time === .23)) {
          origin = pose.position; time = .23;
        }
        target = null;
        changeMode("playing"); wake();
      },
    };
    function onDown(e: PointerEvent) {
      if (count < 2 || !e.isPrimary || e.button !== 0) return;
      if (manualLanding && playback !== "complete") return;
      if (e.pointerType === "touch" && !(e.target as HTMLElement).closest(".lghelix-drag-area")) return;
      const current = Math.round(pose.position);
      pointer = {id:e.pointerId, startY:e.clientY, startX:e.clientX, value:pose.position, moved:false,
        lastPhoto:current + count - 1 - wrap(current,count), pastEnd:false};
      stage.setPointerCapture(e.pointerId);
    }
    function onMove(e: PointerEvent) {
      if (!pointer || e.pointerId !== pointer.id) return;
      const dy = pointer.startY - e.clientY, dx = pointer.startX - e.clientX;
      if (!pointer.moved && Math.max(Math.abs(dy), Math.abs(dx)) < 5) return;
      pointer.moved = true;
      const value = pointer.value + (Math.abs(dy) >= Math.abs(dx) ? dy : dx) / Math.max(84, Math.min(height*.26, 220));
      pointer.pastEnd = closeAtEnd && value >= pointer.lastPhoto + .45;
      go(closeAtEnd ? Math.min(value, pointer.lastPhoto) : value);
    }
    function onUp(e: PointerEvent) {
      if (!pointer || pointer.id !== e.pointerId) return;
      const {moved, pastEnd, lastPhoto} = pointer;
      pointer = null;
      if (moved && pastEnd && e.type !== "pointercancel") landAt(lastPhoto);
      else if (moved) go(Math.round(target ?? pose.position));
    }
    function measure() { width = stage.clientWidth; height = stage.clientHeight; render(); }
    function onPreference() {
      const wasPlaying = playback === "playing";
      animate = !media.matches && count > 1;
      target = null; opening = false; holdSeconds = 0; stopFrame();
      if (browse && manualLanding && playback !== "complete") { landAt(manualLanding.to); return; }
      if (browse && playback !== "complete") {
        pose = {position:Math.round(pose.position),lift:1,open:1}; origin = pose.position; time = .23;
      }
      if (playback !== "complete") changeMode(browse && wasPlaying ? "playing" : "paused");
      render();
      if (browse && wasPlaying) wake();
    }
    function onVisibility() { if (document.hidden) stopFrame(); else wake(); }
    function loadRenderer() {
      renderer?.dispose();
      renderer = openHelixRenderer(surface, images, ok => {
        if (!disposed) { gpu = ok; render(); }
      });
    }
    function lost(e: Event) { e.preventDefault(); gpu = false; render(); }
    if (count > 1) loadRenderer();
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake(); else stopFrame();
    }, {rootMargin:"-5% 0px"});
    observer.observe(stage);
    const resize = new ResizeObserver(measure); resize.observe(stage); measure();
    surface.addEventListener("webglcontextlost", lost);
    surface.addEventListener("webglcontextrestored", loadRenderer);
    media.addEventListener("change", onPreference);
    document.addEventListener("visibilitychange", onVisibility);
    stage.addEventListener("pointerdown",onDown);
    stage.addEventListener("pointermove",onMove);
    stage.addEventListener("pointerup",onUp);
    stage.addEventListener("pointercancel",onUp);
    return () => {
      disposed = true; actions.current = null; stopFrame(); renderer?.dispose();
      observer.disconnect(); resize.disconnect();
      media.removeEventListener("change", onPreference);
      document.removeEventListener("visibilitychange", onVisibility);
      surface.removeEventListener("webglcontextlost", lost);
      surface.removeEventListener("webglcontextrestored", loadRenderer);
      stage.removeEventListener("pointerdown",onDown); stage.removeEventListener("pointermove",onMove);
      stage.removeEventListener("pointerup",onUp); stage.removeEventListener("pointercancel",onUp);
    };
  }, [images, count, duration, autoPlay, side, closeAtEnd, presentation]);

  const photo = images[active], icon = mode === "playing" ? "pause" : mode === "complete" ? "replay" : "play";
  const action = mode === "playing" ? "Pause animation" : mode === "complete" ? "Replay animation" :
    mode === "paused" ? "Resume animation" : "Play animation";
  return <section ref={root} className="lghelix-gallery" aria-roledescription="carousel" aria-labelledby={name} data-path="helix" data-side={side} data-presentation={presentation}
    onKeyDown={e => {
      if (count < 2 || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
      e.preventDefault(); actions.current?.step(e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1);
    }}>
    <style>{playerStyles}</style>
    <div className="lghelix-light" aria-hidden="true" style={{backgroundImage:`url("${photo.src.replace(/["\\]/g,"\\$&")}")`} as CSSProperties}/>
    <div className="lghelix-scene" role="img" ref={scene} tabIndex={count > 1 ? 0 : undefined} aria-label={photo.alt}>
      <div className="lghelix-floor" aria-hidden="true"/>
      <canvas ref={canvas} className="lghelix-canvas" aria-hidden="true" hidden/>
      <div className="lghelix-fallback" ref={fallback} aria-hidden="true">
        {images.map((img,i) => <figure key={i}><img src={img.src} alt="" draggable={false}/></figure>)}
      </div>
      {count > 1 && <div className="lghelix-drag-area" aria-hidden="true" title="Drag to turn the helix"/>}
    </div>
    <h2 className="lghelix-label" id={name}>{label}</h2>
    <footer className="lghelix-footer">
      <div className="lghelix-caption">
        <h3>{photo.title}</h3>
        {photo.credit && (photo.creditUrl ? <a href={photo.creditUrl} target="_blank" rel="noreferrer">{photo.credit}</a> : <p>{photo.credit}</p>)}
      </div>
      {count > 1 && <div className="lghelix-controls" role="group" aria-label="Gallery controls">
        <button type="button" title="Previous photo" aria-label="Previous photo" onClick={() => actions.current?.step(-1)}><Icon name="up"/></button>
        <span aria-label={`Photo ${active+1} of ${count}`}>{String(active+1).padStart(2,"0")} / {String(count).padStart(2,"0")}</span>
        <button type="button" title="Next photo" aria-label="Next photo" onClick={() => actions.current?.step(1)}><Icon name="down"/></button>
        <button type="button" className="lghelix-play" title={action} aria-label={action} onClick={() => actions.current?.toggle()}><Icon name={icon}/></button>
      </div>}
    </footer>
  </section>;
}

function targetsScrollableChild(event: WheelEvent, stage: HTMLElement, horizontal: boolean) {
  for (const target of event.composedPath()) {
    if (target === stage) break;
    if (!(target instanceof HTMLElement)) continue;
    if (target.isContentEditable || target.matches("input, select, textarea")) return true;
    const overflows = horizontal ? target.scrollWidth > target.clientWidth : target.scrollHeight > target.clientHeight;
    if (!overflows) continue;
    const style = getComputedStyle(target);
    if (/auto|scroll|overlay/.test(horizontal ? style.overflowX : style.overflowY)) return true;
  }
  return false;
}

/** One deliberate wheel or trackpad gesture advances one photograph on an open gallery. */
function useCarouselWheel< T extends HTMLElement>(
  stageRef: RefObject< T | null>, enabled: boolean, onStep: (direction: 1 | -1) => void,
) {
  const callback = useRef(onStep);
  useLayoutEffect(() => { callback.current = onStep; }, [onStep]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !enabled) return;
    let lastTime = -Infinity;
    let distance = 0;
    let lockedDirection: -1 | 0 | 1 = 0;
    let steppedAt = -Infinity;
    let peak = 0;

    const wheel = (event: WheelEvent) => {
      if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.altKey) return;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const raw = horizontal ? event.deltaX : event.deltaY;
      if (!raw || targetsScrollableChild(event, stage, horizontal)) return;
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
      const delta = raw * scale;
      const now = performance.now();
      if (now - lastTime > 160) {
        distance = 0;
        lockedDirection = 0;
        peak = 0;
      }
      lastTime = now;
      if (Math.sign(delta) === lockedDirection) {
        // Trackpad momentum fades out. A sustained wheel movement, on the
        // other hand, should carry the visitor through more than one photo.
        if (now - steppedAt < 360 || Math.abs(delta) < Math.max(2, peak * .33)) return;
      } else if (distance && Math.sign(distance) !== Math.sign(delta)) distance = 0;
      peak = Math.max(Math.abs(delta), peak * .96);
      distance += delta;
      if (Math.abs(distance) < (lockedDirection === Math.sign(delta) ? 95 : 26)) return;
      lockedDirection = distance > 0 ? 1 : -1;
      steppedAt = now;
      distance = 0;
      callback.current(lockedDirection);
    };

    stage.addEventListener("wheel", wheel, {passive: false});
    return () => stage.removeEventListener("wheel", wheel);
  }, [stageRef, enabled]);
}

/** Scope gesture activation to the pictured decks; everything else retains native scrolling. */
function useDeckOpener(
  root: RefObject< HTMLElement | null>,
  open: (index: number) => void,
  releasedDeck: RefObject< number | null>,
  quietUntil: RefObject< number>,
  enabled: boolean,
) {
  const latestOpen = useRef(open);
  useLayoutEffect(() => { latestOpen.current = open; }, [open]);
  useEffect(() => {
    const element = root.current;
    if (!element || !enabled) return;
    let accumulated = 0;
    let lastDeck = -1;
    let lastWheel = 0;
    let finger: { index: number; id: number; x: number; y: number } | null = null;
    const choice = (target: EventTarget | null) => target instanceof Element
      ? target.closest< HTMLButtonElement>("button[data-deck-index]") : null;

    const wheel = (event: WheelEvent) => {
      if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey || event.altKey) return;
      const now = performance.now();
      const button = choice(event.target);
      if (element.dataset.sequence === "handoff") {
        event.preventDefault();
        quietUntil.current = now + 140;
        return;
      }
      // Momentum from the opening gesture must not skip the first photograph.
      if (!button) {
        if (now < quietUntil.current && event.target instanceof Element && event.target.closest(".lghelix-deck-view")) {
          event.preventDefault();
        }
        return;
      }
      const index = Number(button.dataset.deckIndex);
      const raw = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (!raw || (releasedDeck.current === index && raw > 0)) return;
      event.preventDefault();
      const delta = raw * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1);
      if (now - lastWheel > 180 || index !== lastDeck) accumulated = 0;
      lastDeck = index;
      lastWheel = now;
      accumulated += delta;
      if (Math.abs(accumulated) < 10) return;
      accumulated = 0;
      quietUntil.current = now + 240;
      latestOpen.current(index);
    };

    const touchStart = (event: TouchEvent) => {
      const button = choice(event.target);
      const first = event.touches[0];
      finger = button && event.touches.length === 1
        ? { index: Number(button.dataset.deckIndex), id: first.identifier, x: first.clientX, y: first.clientY } : null;
    };
    const touchMove = (event: TouchEvent) => {
      if (!finger || event.touches.length !== 1 || !event.cancelable) { finger = null; return; }
      const touch = event.touches[0];
      if (touch.identifier !== finger.id) return;
      const dy = finger.y - touch.clientY, dx = finger.x - touch.clientX;
      if (releasedDeck.current === finger.index && dy > 0 && Math.abs(dy) >= Math.abs(dx)) return;
      if (Math.max(Math.abs(dy), Math.abs(dx)) < 8) return;
      event.preventDefault();
      const index = finger.index;
      finger = null;
      latestOpen.current(index);
    };
    const touchEnd = () => { finger = null; };
    element.addEventListener("wheel", wheel, { capture: true, passive: false });
    element.addEventListener("touchstart", touchStart, { passive: true });
    element.addEventListener("touchmove", touchMove, { passive: false });
    element.addEventListener("touchend", touchEnd);
    element.addEventListener("touchcancel", touchEnd);
    return () => {
      element.removeEventListener("wheel", wheel, true);
      element.removeEventListener("touchstart", touchStart);
      element.removeEventListener("touchmove", touchMove);
      element.removeEventListener("touchend", touchEnd);
      element.removeEventListener("touchcancel", touchEnd);
    };
  }, [root, releasedDeck, quietUntil, enabled]);
}

type HelixPose = { position: number; lift: number; open: number };

function helixGeometry(width: number, height: number, browse: boolean) {
  const sheetWidth = browse
    ? Math.min(width * (width < 600 ? .60 : .45), height * .53, 740)
    : Math.min(width * (width < 600 ? .68 : .49), height * 1.10, 880);
  return {sheetWidth, turn: browse ? 1.03 : 1.27, pitch: browse ? .90 : .79};
}

// A subdivided sheet bends around a vertical drum. Geometry and depth determine
// the silhouette; the photograph stays on the same sheet throughout the cycle.
const vertex = `
  attribute vec2 point;
  uniform vec2 viewport;
  uniform vec2 sheet;
  uniform float slot, card, lift, unfold, hand, turnStep, pitch;
  varying vec2 uv;
  varying float facing;
  void main() {
    uv = point;
    float u = point.x - .5, v = .5 - point.y;
    float r = sheet.x * .78;
    float theta = slot * turnStep + u * 1.33;
    float depth = r * (cos(theta) - 1.);
    float focal = 3.9 * r;
    float zoom = focal / (focal - depth);
    vec2 spiral = vec2(r * sin(theta), (v + slot * pitch) * sheet.y) * zoom;
    // Layered floor pile -> suspended sheaf -> continuous curved column.
    float edge = min(card, 9.);
    vec2 floorPoint = vec2(u * sheet.x * .78, v * sheet.y * .31 - edge * 1.9);
    float turn = -.13 * hand;
    floorPoint = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * floorPoint;
    floorPoint += vec2(viewport.x * .13 * hand, -viewport.y * .22);
    vec2 lifted = vec2(u * sheet.x * .72 + clamp(slot,-3.,3.) * sheet.x * .1,
                       v * sheet.y * .83 + clamp(slot,-3.,3.) * sheet.y * .17);
    vec2 pos = mix(mix(floorPoint, lifted, lift), spiral, unfold);
    // Homogeneous interpolation keeps photos on their curved sheets.
    float w = mix(1., 1./zoom, unfold);
    gl_Position = vec4(pos / (viewport * .5) * w, 0., w);
    facing = cos(theta);
  }`;

const fragment = `
  precision highp float;
  uniform sampler2D artwork;
  uniform vec2 sheet, imageSize;
  uniform float focus, alpha, pixelRatio, unfold;
  varying vec2 uv;
  varying float facing;
  float ordered(vec2 p) {
    vec2 a = mod(floor(p), 2.);
    return 2. * a.x + 3. * a.y - 4. * a.x * a.y;
  }
  void main() {
    vec2 pixels = (uv - .5) * sheet;
    float radius = min(10., sheet.x * .022);
    vec2 q = abs(pixels) - sheet * .5 + radius;
    float margin = -(length(max(q, 0.)) + min(max(q.x,q.y),0.) - radius);
    if (margin < 0.) discard;
    float rim = 1. - smoothstep(1., clamp(sheet.x*.014, 4., 8.), margin);
    vec2 crop = vec2(min(1., (sheet.x/sheet.y)/(imageSize.x/imageSize.y)),
                     min(1., (imageSize.x/imageSize.y)/(sheet.x/sheet.y)));
    vec2 refracted = uv - sign(uv - .5) * rim * vec2(.008,.014);
    vec2 lookup = .5 + (refracted - .5) * crop;
    vec3 color = texture2D(artwork, lookup).rgb;
    float silver = pow(abs(facing), 3.) * .38 + .28 + .15 * sin(pixels.y * .019);
    vec3 rimTint = mix(vec3(.71,.85,1.), vec3(1.,.91,.78), uv.y * .46);
    color = mix(color, rimTint * silver, rim * .69);
    color += (1. - smoothstep(.45,1.45,margin)) * vec3(.64,.71,.75);
    // Receding sheets progressively lose tonal levels and dissolve into small
    // ordered cells. The foreground keeps the full photographic tonal range.
    vec2 p = floor(gl_FragCoord.xy / (2.6 * pixelRatio));
    float tone = (4. * ordered(p) + ordered(floor(p * .5)) + .5)/16.;
    vec3 printColor = floor(color * 5. + tone) / 5.;
    color = mix(color, printColor, focus * .8);
    float coverage = mix(1., smoothstep(tone - .22, tone + .22, 1. - .72 * focus), focus);
    float turnAway = mix(1., smoothstep(-.38,.18,facing), unfold * .86);
    gl_FragColor = vec4(color, alpha * coverage * turnAway * smoothstep(0., .8, margin));
  }`;

const smoothCoverage = (start: number, end: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
};

function openHelixRenderer(
  canvas: HTMLCanvasElement, pictures: readonly {src: string}[], ready: (success: boolean) => void,
) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const shaders: WebGLShader[] = [];
  const textures: WebGLTexture[] = [];
  const assets: HTMLImageElement[] = [];
  const shaderProgram = gl.createProgram();
  const buffer = gl.createBuffer();
  let disposed = false;
  function dispose() {
    disposed = true;
    for (const img of assets) { img.onload = null; img.onerror = null; }
    textures.forEach(texture => gl!.deleteTexture(texture));
    shaders.forEach(shader => gl!.deleteShader(shader));
    gl!.deleteBuffer(buffer);
    gl!.deleteProgram(shaderProgram);
  }
  if (!shaderProgram || !buffer) { dispose(); return null; }
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { dispose(); return null; }
    shaders.push(shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { dispose(); return null; }
    gl.attachShader(shaderProgram, shader);
  }
  gl.linkProgram(shaderProgram);
  if (!gl.getProgramParameter(shaderProgram, gl.LINK_STATUS)) { dispose(); return null; }
  const uniform = (name: string) => gl.getUniformLocation(shaderProgram, name);
  const controls = {
    viewport: uniform("viewport"), sheet: uniform("sheet"), slot: uniform("slot"), card: uniform("card"),
    lift: uniform("lift"), unfold: uniform("unfold"), size: uniform("imageSize"), focus: uniform("focus"),
    alpha: uniform("alpha"), dpr: uniform("pixelRatio"), hand: uniform("hand"),
    turn: uniform("turnStep"), pitch: uniform("pitch"),
  };
  const vertices: number[] = [];
  for (let n = 0; n <= 54; n++) vertices.push(n / 54, 0, n / 54, 1);
  gl.useProgram(shaderProgram);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const attrib = gl.getAttribLocation(shaderProgram, "point");
  gl.enableVertexAttribArray(attrib);
  gl.vertexAttribPointer(attrib, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(uniform("artwork"), 0);

  let loaded = 0;
  for (const picture of pictures) {
    const texture = gl.createTexture();
    if (!texture) { dispose(); return null; }
    textures.push(texture);
    const img = new Image();
    assets.push(img);
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (disposed) return;
      try {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        if (++loaded === pictures.length) ready(true);
      } catch { ready(false); }
    };
    img.onerror = () => { if (!disposed) ready(false); };
    img.src = picture.src;
  }

  function draw({position, lift, open}: HelixPose, width: number, height: number, hand: 1 | -1, browse: boolean) {
    if (!width || !height || disposed || loaded !== assets.length) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(width * pixelRatio), ph = Math.round(height * pixelRatio);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    gl!.viewport(0,0,pw,ph);
    gl!.clearColor(0,0,0,0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    const {sheetWidth: cardWidth, turn, pitch} = helixGeometry(width, height, browse);
    gl!.uniform2f(controls.viewport, width, height);
    gl!.uniform2f(controls.sheet, cardWidth, cardWidth * .64);
    gl!.uniform1f(controls.dpr, pixelRatio);
    gl!.uniform1f(controls.lift, lift);
    gl!.uniform1f(controls.hand, hand);
    gl!.uniform1f(controls.turn, turn);
    gl!.uniform1f(controls.pitch, pitch);
    gl!.uniform1f(controls.unfold, open);
    const total = assets.length;
    const order = assets.map((img, index) => {
      const slot = ((index - position + total * .5) % total + total) % total - total * .5;
      const rank = ((index - Math.round(position)) % total + total) % total;
      const depth = (1 - open) * -rank / total + open * Math.cos(slot * turn);
      return {img, index, rank, slot, depth};
    }).sort((a,b) => a.depth - b.depth);
    for (const {img,index,rank,slot} of order) {
      const distance = Math.abs(slot);
      const outside = browse && total === 2 ? 1.65 : Math.min(2.85, total / 2);
      const edgeFade = smoothCoverage(Math.max(.5, outside - .5), outside, distance);
      const defocus = smoothCoverage(.46, 2.3, distance) * (browse ? .72 : 1);
      const alpha = 1 - open + open * (1 - edgeFade) * (1 - defocus * .61);
      if (alpha < .004) continue;
      gl!.bindTexture(gl!.TEXTURE_2D, textures[index]);
      gl!.uniform2f(controls.size, img.naturalWidth, img.naturalHeight);
      gl!.uniform1f(controls.slot, slot);
      gl!.uniform1f(controls.card, rank);
      gl!.uniform1f(controls.alpha, alpha);
      gl!.uniform1f(controls.focus, defocus * open);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, vertices.length / 2);
    }
  }
  return { draw, dispose };
}

const deckStyles = `
.lghelix-deck-pair {
  --lghelix-deck-height: var(--gallery-preview-height, clamp(380px, 63vw, 760px));
  --lghelix-deck-air: #1d414a;
  --lghelix-deck-dark: #071c22;
  --lghelix-deck-soft: #b7d2d0;
  position: relative;
  isolation: isolate;
  width: 100%;
  height: var(--lghelix-deck-height);
  min-height: 320px;
  overflow: hidden;
  container: lghelix-decks / size;
  color: var(--lghelix-ink, #f4f5f1);
  background: radial-gradient(ellipse at 45% 84%, var(--lghelix-deck-air), var(--lghelix-deck-dark) 80%);
  font: 400 16px/1.35 "Helvetica Neue", Arial, sans-serif;
  color-scheme: dark;
}
.lghelix-deck-pair[data-style="helix"] { --lghelix-deck-air: var(--lghelix-table, #424447); --lghelix-deck-dark: var(--lghelix-table-shadow, #131518); --lghelix-deck-soft: var(--lghelix-muted, #ccced1); }
.lghelix-deck-pair *, .lghelix-deck-pair *::before, .lghelix-deck-pair *::after { box-sizing: border-box; }
.lghelix-deck-scroll, .lghelix-deck-view { position: absolute; inset: 0; }
.lghelix-deck-scroll {
  --lghelix-deck-travel: clamp(48px, 12cqh, 104px);
  overflow: auto;
  scrollbar-width: none;
}
.lghelix-deck-scroll::-webkit-scrollbar { display: none; }
.lghelix-deck-scroll[aria-hidden="true"] { visibility: hidden; }
.lghelix-deck-view { z-index: 1; }
.lghelix-deck-table {
  position: relative;
  display: flex;
  flex-direction: column;
  height: calc(100% + var(--lghelix-deck-travel));
  padding: clamp(19px, 4cqw, 64px);
}
.lghelix-deck-heading { position: sticky; top: clamp(13px, 2.6cqw, 38px); z-index: 1; pointer-events: none; }
.lghelix-deck-heading h1 { margin: 0; font-size: clamp(23px, 2.7cqw, 46px); font-weight: 500; line-height: 1.05; letter-spacing: -.055em; }
.lghelix-deck-heading p { margin: 8px 0 0; color: var(--lghelix-deck-soft); font-size: clamp(13px, 1.1cqw, 17px); }
.lghelix-deck-touch-hint { display: none; }
@media (pointer: coarse) {
  .lghelix-deck-wheel-hint { display: none; }
  .lghelix-deck-touch-hint { display: inline; }
}
.lghelix-deck-choices {
  flex: 1;
  min-height: 0;
  width: min(100%, 1320px);
  margin-inline: auto;
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 4%;
}
.lghelix-deck-choice {
  --tilt: -8deg;
  --splay: -1.8deg;
  flex: 1 1 0;
  min-width: 0;
  max-width: 530px;
  display: grid;
  justify-items: center;
  border: 0;
  border-radius: 12px;
  padding: clamp(6px, 1.5cqw, 22px);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  -webkit-tap-highlight-color: transparent;
}
.lghelix-deck-choice { transform: translateY(calc(-.24 * var(--lghelix-deck-travel))); }
.lghelix-deck-choice:nth-child(even) { --tilt: 8deg; --splay: 1.8deg; transform: translateY(calc(.24 * var(--lghelix-deck-travel))); }
.lghelix-deck-choice:focus-visible, .lghelix-deck-back:focus-visible { outline: 2px solid var(--color-ring, #d3f6ff); outline-offset: 3px; }
.lghelix-deck-stack {
  position: relative;
  display: block;
  width: min(88%, 430px, 68cqh);
  aspect-ratio: 1.6;
  perspective: 1000px;
  pointer-events: none;
}
.lghelix-deck-stack::before {
  content: "";
  position: absolute;
  inset: 50% -2% -1%;
  border-radius: 50%;
  transform: rotate(var(--tilt)) scale(.97, .7);
  background: #030509;
  opacity: .52;
  filter: blur(14px);
}
.lghelix-deck-print {
  position: absolute;
  inset: 0;
  overflow: hidden;
  display: block;
  padding: 2px;
  border-radius: clamp(5px, .8cqw, 14px);
  background: linear-gradient(130deg, #fffd, #a6c8d280 40%, #3a4548 72%, #e9fcff);
  box-shadow: 0 1px 0 #e7feffb8, 0 3px 5px #070b0e73;
  transform: translateY(calc(var(--sheet) * 4px)) rotate(var(--tilt)) rotateX(46deg) rotateZ(calc(var(--sheet) * var(--splay)));
  transition: transform .26s ease;
}
.lghelix-deck-print img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
.lghelix-deck-print::after {
  content: "";
  position: absolute;
  inset: 2px;
  border-radius: inherit;
  box-shadow: inset 0 1px 1px #fffe, inset 0 -2px 3px #a0c1cc80;
  background: linear-gradient(145deg, #d4f5ff1c, transparent 34%);
}
@media (hover: hover) {
  .lghelix-deck-choice:hover .lghelix-deck-print {
    transform: translateY(calc(var(--sheet) * 4px - 5px)) rotate(var(--tilt)) rotateX(36deg) rotateZ(calc(var(--sheet) * var(--splay)));
  }
}
.lghelix-deck-legend {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 3px 16px;
  width: min(88%, 430px, 68cqh);
  margin-top: clamp(23px, min(4cqw, 7cqh), 48px);
  text-align: left;
}
.lghelix-deck-name { font-size: clamp(17px, 2.2cqw, 32px); font-weight: 500; line-height: 1.12; letter-spacing: -.045em; }
.lghelix-deck-detail { grid-row: 2; grid-column: 1; font-size: clamp(11px, 1cqw, 14px); color: var(--lghelix-deck-soft); }
.lghelix-deck-open {
  grid-column: 2;
  grid-row: 1 / 3;
  border: 1px solid #e1f3ff65;
  border-radius: 50%;
  display: grid;
  place-items: center;
  width: clamp(30px, 3.1cqw, 43px);
  aspect-ratio: 1;
  background: #d6ebee0d;
}
.lghelix-deck-view > .lghelix-gallery { height: 100%; }
.lghelix-deck-view > section:focus { outline: none; }
.lghelix-deck-back {
  position: absolute;
  z-index: 2;
  top: clamp(12px, 3.4cqw, 42px);
  right: clamp(12px, 3.4cqw, 42px);
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 42px;
  padding: 0 15px;
  border: 1px solid #ebf5ff5c;
  border-radius: 999px;
  background: #0b1119a6;
  backdrop-filter: blur(12px);
  color: #f4f6f8;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  cursor: pointer;
}
.lghelix-deck-back:hover { background: #18232bea; }
.lghelix-deck-back span { font-size: 18px; }
@container lghelix-decks (max-width: 650px) and (min-height: 470px) {
  .lghelix-deck-choices { flex-direction: column; justify-content: center; align-items: start; gap: clamp(10px, 3cqh, 36px); }
  .lghelix-deck-choice { width: 74%; align-self: start; flex: 0 1 auto; padding: 3px; }
  .lghelix-deck-choice:nth-child(even) { align-self: end; }
  .lghelix-deck-stack, .lghelix-deck-legend { width: min(94%, 33cqh, 310px); }
  .lghelix-deck-name { font-size: clamp(18px, 4.5cqw, 25px); }
  .lghelix-deck-open { width: 32px; }
}
@container lghelix-decks (max-width: 480px) and (max-height: 469px) {
  .lghelix-deck-choices { gap: 12px; }
  .lghelix-deck-choice { padding: 3px; }
  .lghelix-deck-stack, .lghelix-deck-legend { width: 100%; }
  .lghelix-deck-legend { grid-template-columns: 1fr; }
  .lghelix-deck-open { display: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .lghelix-deck-table, .lghelix-deck-view { animation: lghelix-deck-appear .2s ease-out both; }
  @keyframes lghelix-deck-appear { from { opacity: 0; } to { opacity: 1; } }
}
@media (prefers-reduced-motion: reduce) { .lghelix-deck-print { transition: none; } }
`;

const playerStyles = `
.lghelix-gallery {
  position:relative; isolation:isolate; overflow:hidden; container:lghelix / inline-size;
  width:100%; height:var(--gallery-preview-height,clamp(340px,68vw,760px)); min-height:260px;
  background:var(--lghelix-surface, #11151a); color:var(--lghelix-ink, #f5f6f7); font:400 14px/1.4 "Helvetica Neue",Arial,sans-serif;
  -webkit-font-smoothing:antialiased; --lghelix-lift:0;
}
.lghelix-gallery *, .lghelix-gallery *::after {box-sizing:border-box}
.lghelix-light {
  position:absolute; inset:-11%; z-index:-1; pointer-events:none; background-position:center; background-size:cover;
  filter:blur(46px) saturate(.62); opacity:.19;
}
.lghelix-scene, .lghelix-canvas, .lghelix-fallback {position:absolute; inset:0; width:100%; height:100%}
.lghelix-scene {overflow:hidden; cursor:grab; outline-offset:-4px; touch-action:pan-y pinch-zoom}
.lghelix-scene:active {cursor:grabbing}
.lghelix-gallery [hidden] {display:none}
.lghelix-drag-area {position:absolute; inset:20% 14%; touch-action:none}
.lghelix-scene:focus-visible, .lghelix-gallery :is(a,button):focus-visible {outline:2px solid var(--color-ring, #add8ff)}
.lghelix-floor {
  position:absolute; left:63%; top:77%; width:32%; height:8%; transform:translate(-50%,-50%) rotate(6deg);
  border-radius:100%; background:radial-gradient(ellipse,#020306b8 0%,transparent 70%);
  opacity:calc(1 - var(--lghelix-lift)); pointer-events:none;
}
.lghelix-gallery[data-side="left"] .lghelix-floor {left:37%; transform:translate(-50%,-50%) rotate(-6deg)}
.lghelix-fallback {pointer-events:none}
.lghelix-fallback figure {
  position:absolute; top:50%; left:50%; width:var(--lghelix-width,47%); aspect-ratio:1.56;
  margin:0; transform:translate(-50%,-50%); opacity:0; padding:3px; overflow:hidden;
  border:1px solid #f8ffffbf; border-radius:8px; background:linear-gradient(145deg,#edf8fcbd,#7f959d38 52%,#d7e4f6cc);
  box-shadow:0 3px 12px #06090d3d;
}
.lghelix-fallback figure:first-child {opacity:1}
.lghelix-fallback img {display:block; width:100%; height:100%; object-fit:cover; border-radius:4px}
.lghelix-label {
  position:absolute; top:clamp(20px,4.7cqw,66px); left:clamp(20px,4.7cqw,66px); margin:0; pointer-events:none;
  font-family:inherit; font-size:clamp(16px,1.5cqw,24px); font-weight:500; line-height:1.14;
  letter-spacing:-.035em; text-shadow:0 1px 5px #000a;
}
.lghelix-footer {
  position:absolute; bottom:0; left:0; width:100%; display:flex; align-items:end; justify-content:space-between;
  gap:12px; padding:42px clamp(20px,4.7cqw,66px) max(clamp(20px,3.9cqw,52px), env(safe-area-inset-bottom));
  background:linear-gradient(to top,rgba(4,6,9,.65),transparent); pointer-events:none;
}
.lghelix-caption {max-width:67%; text-shadow:0 1px 4px #0008}
.lghelix-caption h3 {margin:0; font-size:clamp(22px,3.1cqw,45px); font-weight:500; line-height:1.07; letter-spacing:-.045em}
.lghelix-caption :is(p,a) {display:inline-block; margin:6px 0 0; font-size:12px; line-height:1.3; color:#e1e4e8}
.lghelix-caption a {pointer-events:auto; text-underline-offset:3px; text-decoration-color:#9da4ab}
.lghelix-controls {
  pointer-events:auto; display:flex; flex:none; align-items:center; border-radius:26px; padding:1px 5px;
  border:1px solid #d9ebff63; background:linear-gradient(157deg,#ccd9e02e, #12192171 55%,#c7d1dc21);
  box-shadow:inset 0 1px 1px #fff6,inset 0 -1px 1px #d4f0ff3d,0 5px 15px #0004;
  backdrop-filter:blur(13px) saturate(1.45); -webkit-backdrop-filter:blur(13px) saturate(1.45);
}
.lghelix-controls button {
  display:grid; place-items:center; width:38px; height:42px; padding:0; border:0; border-radius:50%;
  background:transparent; color:inherit; cursor:pointer; touch-action:manipulation;
}
.lghelix-controls button:hover {background:#ebf4ff20}
.lghelix-controls button:focus-visible {outline-offset:0}
.lghelix-controls svg {width:18px;height:18px}
.lghelix-controls span {min-width:43px;text-align:center;white-space:nowrap;font:500 11px/1.3 Arial,sans-serif;font-variant-numeric:tabular-nums}
.lghelix-controls .lghelix-play {margin-left:4px;position:relative}
.lghelix-play::after {content:"";position:absolute;left:-3px;top:12px;bottom:12px;width:1px;background:#d8e9f450}
@container lghelix (max-width:510px) {
  .lghelix-footer {align-items:start; flex-direction:column; gap:12px; padding:32px 19px max(18px,env(safe-area-inset-bottom))}
  .lghelix-caption {max-width:100%}
  .lghelix-caption h3 {font-size:25px}
  .lghelix-label {top:max(19px,env(safe-area-inset-top));left:19px}
  .lghelix-drag-area {inset:25% 10%}
}
`;


demo.tsx
"use client";

import type { CSSProperties } from "react";
import { LiquidGlassHelixCarousel } from "@/components/ui/liquid-glass-helix-carousel";

const galleries = [
  {
    "label": "Concrete rhythms",
    "images": [
      {
        "src": "https://cdn.21st.dev/assets/mirror/2f/2f3beeddb3ded0f893e416477d6141ed8b8f5ec7da7a9803a6d221a68f306e94.webp",
        "title": "Ochre stairwell",
        "alt": "A sweeping ochre concrete stairway rises toward an oval opening of blue sky.",
        "credit": "Original generated artwork"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/bb/bb7f62014abd4cd9d02a5a2cfeec1dc984cdae6aad5ea9a9ec86fd46809a9848.webp",
        "title": "Silver sails",
        "alt": "Curved silver panels of the Walt Disney Concert Hall overlap under a blue sky.",
        "credit": "Tobias Keller",
        "creditUrl": "https://unsplash.com/photos/2ecH5Lw3zSk"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/05/05de7e4e9c3e0a1c2b05a935de72e48e67d4168a21d5e6bdbebeba9f7501b140.webp",
        "title": "Skywell",
        "alt": "A warm curved opening frames a tower and a crescent of turquoise sky.",
        "credit": "Coline Beulin",
        "creditUrl": "https://unsplash.com/photos/oLWGI-Q76Yc"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/e9/e91a24329b4c45da4a28237aae8adc970063a4709354a08807d287bd925ce9ee.webp",
        "title": "Concrete turn",
        "alt": "A monumental concrete ramp sweeps across its own shadow in black and white.",
        "credit": "Jonny James",
        "creditUrl": "https://unsplash.com/photos/ulFAi1jkNcA"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/63/63eefdd7b934fe07df7df94a219e3b85c9c9ccb82537ed76efadea809ba10732.webp",
        "title": "Louver",
        "alt": "Silver fins trace a tight bend across a dark facade.",
        "credit": "Erik Eastman",
        "creditUrl": "https://unsplash.com/photos/-6zFVL4YuaM"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/e5/e5a8d3f61bf20521871693d58fb85574989039116ff11ca9c4fab51d4621dd11.webp",
        "title": "Timber wave",
        "alt": "Warm light falls into a pair of sweeping hollows in a wooden ceiling.",
        "credit": "zai Dan",
        "creditUrl": "https://unsplash.com/photos/JS3BH31COQg"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/79/79a24c8eb65b3e8dc56635e41ae41567f21aeba1b34047df29dc368eedd6a897.webp",
        "title": "White stair",
        "alt": "A narrow staircase climbs a pale concrete wall in a field of white.",
        "credit": "Rubén García",
        "creditUrl": "https://unsplash.com/photos/R-wQExeiGrc"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/79/79e80db151e70a4616fa49e76b426b2676e84108dfd5023d9162482acc37b935.webp",
        "title": "Sawtooth",
        "alt": "Diagonal rows of angular facade panels alternate cool shadow and warm light.",
        "credit": "Christian Holzinger",
        "creditUrl": "https://unsplash.com/photos/CUY_YHhCFl4"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/dd/ddeea9d6fe2e2bc546bbfbb2d4083ec00252fa9eb9770564c84b61521342ccdf.webp",
        "title": "Crosshatch",
        "alt": "Dark diamond mullions cross glass panels reflecting a silvery sky.",
        "credit": "Martin Adams",
        "creditUrl": "https://unsplash.com/photos/6_jamaU00bI"
      }
    ]
  },
  {
    "label": "Color fields",
    "images": [
      {
        "src": "https://cdn.21st.dev/assets/mirror/96/962ad6b1f4d0e83ff5d35a23ba8f0b56c56da05e78470ce5c2a37ed62c71b453.webp",
        "title": "Copper current",
        "alt": "Copper light touches folded dark teal surfaces.",
        "credit": "Martin Martz",
        "creditUrl": "https://unsplash.com/photos/qqyUN78RmgI"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/82/8252bc270f616e8be77ad565a367cba867dcc2a57935525fdec5ddb4a6d3f323.webp",
        "title": "Crossfade",
        "alt": "Blue, violet, and teal planes meet across a sharp diagonal.",
        "credit": "Martin Martz",
        "creditUrl": "https://unsplash.com/photos/5bWWxcpAjZ4"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/f9/f90768eb1e6aa1893f020a06e9c183a117ce9cbd89868c4a97ab4fe4edc973be.webp",
        "title": "Glacial light",
        "alt": "A turquoise field fades into a broad band of pale green and white.",
        "credit": "Ikhlas",
        "creditUrl": "https://unsplash.com/photos/f8j9du8HWdQ"
      },
      {
        "src": "https://cdn.21st.dev/assets/mirror/c4/c485377a33e6bdc325755392b20b2fba88bf09b7bc817720c31379260abc5472.webp",
        "title": "After dark",
        "alt": "Soft traces of magenta and cobalt glow in a dark indigo field.",
        "credit": "Antonius Harel",
        "creditUrl": "https://unsplash.com/photos/8r4HuboCcaQ"
      }
    ]
  }
];

const settings = { title: "Helix galleries", tourDuration: 20 };

export default function Demo(props: Partial<typeof settings>) {
  const { title, tourDuration } = { ...settings, ...props };
  return (
    <LiquidGlassHelixCarousel
      galleries={galleries}
      title={title}
      duration={Math.max(1, tourDuration)}
      style={{ width: "100vw", "--gallery-preview-height": "max(320px, 100svh)" } as CSSProperties}
    />
  );
}

```

Implementation Guidelines
 1. Analyze the component structure and identify all required dependencies
 2. Review the component's argumens and state
 3. Identify any required context providers or hooks and install them
 4. Questions to Ask
 - What data/props will be passed to this component?
 - Are there any specific state management requirements?
 - Are there any required assets (images, icons, etc.)?
 - What is the expected responsive behavior?
 - What is the best place to use this component in the app?

Steps to integrate
 0. Copy paste all the code above in the correct directories
 1. Install external dependencies
 2. Fill image assets with Unsplash stock images you know exist
 3. Use lucide-react icons for svgs or logos if component requires them

