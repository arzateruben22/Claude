// Long YouTube video (1920x1080).
// Order: 3s logo intro, then each chapter (a title card, then its footage with zooms and captions),
// a lower third with the handle early on, and a closing end screen for YouTube's end-screen elements.
import React from 'react';
import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, HANDLE, Mark, Wordmark} from './brand';
import {Avatar, Captions, Clip, Footage, Word} from './parts';

export type Chapter = {
  title: string;       // chapter card text, also used for YouTube chapters
  clip: Clip;
  seconds: number;     // footage length (after the 2s card)
  words?: Word[];      // captions, timed from the start of this chapter's footage
};
export type LongProps = {chapters: Chapter[]; avatar?: string};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const INTRO = 3, CARD = 2, OUTRO = 12;

const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 15}});
  const out = interpolate(f, [INTRO * fps - 10, INTRO * fps], [1, 0], clamp);
  return <AbsoluteFill style={{background: C.bg, justifyContent: 'center', alignItems: 'center', opacity: out}}><div style={{transform: `scale(${0.9 + 0.1 * p})`, opacity: p}}><Wordmark size={110} /></div></AbsoluteFill>;
};

const Card: React.FC<{n: number; title: string}> = ({n, title}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 18}});
  return (
    <AbsoluteFill style={{background: C.bg, justifyContent: 'center', padding: '0 160px'}}>
      <div style={{fontFamily: FONT, fontWeight: 300, fontSize: 150, color: C.rose, lineHeight: 1, opacity: p}}>{n}</div>
      <div style={{fontFamily: FONT, fontWeight: 600, fontSize: 96, color: C.ink, lineHeight: 1.05, maxWidth: 1400, transform: `translateX(${(1 - p) * 60}px)`, opacity: p}}>{title}</div>
    </AbsoluteFill>
  );
};

const LowerThird: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = Math.min(spring({frame: f, fps, config: {damping: 16}}), interpolate(f, [5 * fps - 10, 5 * fps], [1, 0], clamp));
  return (
    <div style={{position: 'absolute', left: 60, bottom: 70, display: 'flex', alignItems: 'center', gap: 18, background: C.bg, borderRadius: 999, padding: '16px 34px 16px 20px', transform: `translateX(${(1 - p) * -500}px)`}}>
      <Mark size={54} /><span style={{fontFamily: FONT, fontWeight: 600, fontSize: 38, color: C.ink}}>{HANDLE}</span>
    </div>
  );
};

const Outro: React.FC = () => (
  <AbsoluteFill style={{background: C.bg, padding: 100, justifyContent: 'space-between'}}>
    <Wordmark size={64} />
    <div style={{display: 'flex', gap: 60}}>
      {['Next build', 'Free prompt pack'].map((s) => (
        <div key={s} style={{width: 720, height: 405, borderRadius: 24, border: `4px dashed ${C.dusk}`, display: 'flex', alignItems: 'flex-end', padding: 30, fontFamily: FONT, fontWeight: 600, fontSize: 40, color: C.soft}}>{s}</div>
      ))}
    </div>
    <div style={{fontFamily: FONT, fontWeight: 600, fontSize: 44, color: C.rose}}>Comment PROMPTS for the free pack</div>
  </AbsoluteFill>
);

export const longFrames = (p: LongProps, fps: number) => Math.round((INTRO + p.chapters.reduce((a, c) => a + CARD + c.seconds, 0) + OUTRO) * fps);

export const QHLong: React.FC<LongProps> = ({chapters, avatar}) => {
  const {fps} = useVideoConfig();
  let at = INTRO * fps;
  return (
    <AbsoluteFill style={{background: C.bg}}>
      <Sequence durationInFrames={INTRO * fps}><Intro /></Sequence>
      {chapters.map((c, i) => {
        const card = at, foot = at + CARD * fps, len = Math.round(c.seconds * fps);
        at = foot + len;
        return (
          <React.Fragment key={i}>
            <Sequence from={card} durationInFrames={CARD * fps}><Card n={i + 1} title={c.title} /></Sequence>
            <Sequence from={foot} durationInFrames={len}>
              <Footage clip={c.clip} />
              {c.words && <div style={{position: 'absolute', bottom: 90, width: '100%', padding: '0 200px'}}><Captions words={c.words} size={64} /></div>}
              <Avatar src={avatar} size={260} style={{right: 50, bottom: 50}} />
              {i === 0 && <LowerThird />}
            </Sequence>
          </React.Fragment>
        );
      })}
      <Sequence from={at}><Outro /></Sequence>
    </AbsoluteFill>
  );
};
