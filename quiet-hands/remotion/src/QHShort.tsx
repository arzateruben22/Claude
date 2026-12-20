// Vertical short (1080x1920) for TikTok, Reels and Shorts.
// Layout: hook box up top for the first seconds, the screen recording framed in the middle with zooms,
// captions under it, handle at the bottom, and an end card ("full build on YouTube · comment PROMPTS").
import React from 'react';
import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, HANDLE, Mark} from './brand';
import {Avatar, Captions, Clip, Footage, Word} from './parts';

export type ShortProps = {
  clip: Clip;          // the screen recording (or a still while testing)
  hook: string;        // big text for the first seconds; \n for a line break
  hookSecs: number;
  words: Word[];       // caption words, timed from the start of the short
  seconds: number;     // length of the short before the end card
  endLine: string;     // end card text
  avatar?: string;     // optional HeyGen clip for the corner bubble
  fill?: boolean;      // true: footage fills the whole 9:16 frame (hands/desk shots); false: framed box (screen recordings)
};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const END_SECS = 2.5;

const Hook: React.FC<{text: string; secs: number}> = ({text, secs}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const inP = spring({frame: f, fps, config: {damping: 14, stiffness: 170}});
  const out = interpolate(f, [secs * fps - 6, secs * fps], [1, 0], clamp);
  return (
    <div style={{position: 'absolute', top: 200, width: '100%', display: 'flex', justifyContent: 'center', opacity: out, transform: `scale(${0.85 + 0.15 * inP})`}}>
      <div style={{background: C.rose, color: C.bg, fontFamily: FONT, fontWeight: 800, fontSize: 66, lineHeight: 1.1, textAlign: 'center', padding: '28px 44px', borderRadius: 28, maxWidth: 960, whiteSpace: 'pre-line', letterSpacing: '-0.01em'}}>{text}</div>
    </div>
  );
};

const EndCard: React.FC<{line: string}> = ({line}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 16}});
  return (
    <AbsoluteFill style={{background: C.bg, justifyContent: 'center', alignItems: 'center', gap: 50, opacity: Math.min(1, f / 6)}}>
      <div style={{transform: `scale(${0.8 + 0.2 * p})`}}><Mark size={220} /></div>
      <div style={{fontFamily: FONT, fontWeight: 800, fontSize: 76, color: C.ink, textAlign: 'center', whiteSpace: 'pre-line', lineHeight: 1.1, padding: '0 80px'}}>{line}</div>
      <div style={{fontFamily: FONT, fontWeight: 600, fontSize: 48, color: C.rose}}>{HANDLE}</div>
    </AbsoluteFill>
  );
};

export const QHShort: React.FC<ShortProps> = ({clip, hook, hookSecs, words, seconds, endLine, avatar, fill}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const main = Math.round(seconds * fps);
  const drift = 1 + 0.03 * Math.min(1, f / main);
  return (
    <AbsoluteFill style={{background: C.bg}}>
      <Sequence durationInFrames={main}>
        {fill ? (
          <>
            <AbsoluteFill style={{transform: `scale(${drift})`}}><Footage clip={clip} /></AbsoluteFill>
            <AbsoluteFill style={{background: `linear-gradient(${C.bg}cc 0%, transparent 28%, transparent 55%, ${C.bg}ee 85%)`}} />
          </>
        ) : (
          <>
            <div style={{position: 'absolute', width: 900, height: 900, borderRadius: 450, left: 90, top: 520, background: C.rose, opacity: 0.12, filter: 'blur(160px)'}} />
            <div style={{position: 'absolute', left: 40, top: 560, width: 1000, height: 640, transform: `scale(${drift})`, boxShadow: '0 30px 80px rgba(0,0,0,.6)', borderRadius: 26}}>
              <Footage clip={clip} radius={26} />
            </div>
          </>
        )}
        <Hook text={hook} secs={hookSecs} />
        <div style={{position: 'absolute', top: 1290, width: '100%', padding: '0 60px'}}><Captions words={words} size={96} skipBefore={hookSecs} /></div>
        <Avatar src={avatar} size={300} style={{right: 50, top: 1500}} />
        <div style={{position: 'absolute', bottom: 120, width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18}}>
          <Mark size={56} />
          <span style={{fontFamily: FONT, fontWeight: 600, fontSize: 40, color: C.soft}}>{HANDLE}</span>
        </div>
      </Sequence>
      <Sequence from={main}><EndCard line={endLine} /></Sequence>
    </AbsoluteFill>
  );
};
