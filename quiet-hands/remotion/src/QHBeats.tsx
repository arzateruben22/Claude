// Multi-clip vertical short: a run of "beats" (clips) with a label and a line of text on each,
// a hook over the first beat, and the end card. Good for montages like "AI roasted my B-roll".
import React from 'react';
import {AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig, interpolate} from 'remotion';
import {C, FONT, HANDLE, Mark} from './brand';
import {Footage} from './parts';

export type Beat = {src: string; seconds: number; label: string; line: string; fill: boolean};
export type BeatsProps = {hook: string; hookSecs: number; beats: Beat[]; endLine: string};
export const BEATS_END = 2.5;

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

const BeatText: React.FC<{label: string; line: string; delay: number}> = ({label, line, delay}) => {
  const f = useCurrentFrame() - delay;
  const {fps} = useVideoConfig();
  if (f < 0) return null;
  const p = spring({frame: f, fps, config: {damping: 15, stiffness: 180}});
  return (
    <div style={{position: 'absolute', bottom: 300, left: 60, right: 60, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 18, transform: `translateY(${(1 - p) * 40}px)`, opacity: p}}>
      <div style={{background: C.rose, color: C.bg, fontFamily: FONT, fontWeight: 800, fontSize: 44, padding: '8px 22px', borderRadius: 12}}>{label}</div>
      <div style={{background: C.bg, color: C.ink, fontFamily: FONT, fontWeight: 800, fontSize: 64, lineHeight: 1.12, padding: '18px 28px', borderRadius: 18, whiteSpace: 'pre-line'}}>{line}</div>
    </div>
  );
};

const Hook: React.FC<{text: string; secs: number}> = ({text, secs}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const inP = spring({frame: f, fps, config: {damping: 14, stiffness: 170}});
  const out = interpolate(f, [secs * fps - 6, secs * fps], [1, 0], clamp);
  return (
    <div style={{position: 'absolute', top: 220, width: '100%', display: 'flex', justifyContent: 'center', opacity: out, transform: `scale(${0.85 + 0.15 * inP})`}}>
      <div style={{background: C.rose, color: C.bg, fontFamily: FONT, fontWeight: 800, fontSize: 76, lineHeight: 1.08, textAlign: 'center', padding: '28px 44px', borderRadius: 28, maxWidth: 980, whiteSpace: 'pre-line'}}>{text}</div>
    </div>
  );
};

const End: React.FC<{line: string}> = ({line}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 16}});
  return (
    <AbsoluteFill style={{background: C.bg, justifyContent: 'center', alignItems: 'center', gap: 50}}>
      <div style={{transform: `scale(${0.8 + 0.2 * p})`}}><Mark size={220} /></div>
      <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 76, color: C.ink, textAlign: 'center', whiteSpace: 'pre-line', lineHeight: 1.1, padding: '0 80px'}}>{line}</div>
      <div style={{fontFamily: FONT, fontWeight: 600, fontSize: 48, color: C.rose}}>{HANDLE}</div>
    </AbsoluteFill>
  );
};

export const beatsFrames = (p: BeatsProps, fps: number) => Math.round((p.beats.reduce((a, b) => a + b.seconds, 0) + BEATS_END) * fps);

export const QHBeats: React.FC<BeatsProps> = ({hook, hookSecs, beats, endLine}) => {
  const {fps} = useVideoConfig();
  let at = 0;
  return (
    <AbsoluteFill style={{background: C.bg}}>
      {beats.map((b, i) => {
        const from = at, len = Math.round(b.seconds * fps);
        at += len;
        const textDelay = i === 0 ? Math.round(hookSecs * fps) : 6;
        return (
          <Sequence key={i} from={from} durationInFrames={len}>
            {b.fill ? <Footage clip={{src: b.src}} /> : (
              <div style={{position: 'absolute', left: 40, top: 600, width: 1000, height: 562, borderRadius: 26, overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.6)'}}><Footage clip={{src: b.src}} radius={26} /></div>
            )}
            <AbsoluteFill style={{background: `linear-gradient(transparent 50%, ${C.bg}cc 100%)`}} />
            <BeatText label={b.label} line={b.line} delay={textDelay} />
            <div style={{position: 'absolute', bottom: 120, width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18}}>
              <Mark size={52} /><span style={{fontFamily: FONT, fontWeight: 600, fontSize: 38, color: C.soft}}>{HANDLE}</span>
            </div>
          </Sequence>
        );
      })}
      <Sequence durationInFrames={Math.round(hookSecs * fps)}><Hook text={hook} secs={hookSecs} /></Sequence>
      <Sequence from={at}><End line={endLine} /></Sequence>
    </AbsoluteFill>
  );
};
