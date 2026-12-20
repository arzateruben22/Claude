// Pieces shared by the long and short templates: footage with zooms, captions, avatar bubble.
import React from 'react';
import {AbsoluteFill, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {C, FONT} from './brand';

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// A zoom: from second `at` to `until`, push in to `scale` centred on x,y (0..1 of the frame).
export type Zoom = {at: number; until: number; x: number; y: number; scale: number};
// Footage: a screen recording (mp4) or a still (png/jpg) in public/.
export type Clip = {src: string; zooms?: Zoom[]; startFrom?: number};
// Caption words: [start seconds, end seconds, word], e.g. from Whisper.
export type Word = [number, number, string];

const isImg = (s: string) => /\.(png|jpe?g|webp)$/i.test(s);

export const Footage: React.FC<{clip: Clip; radius?: number}> = ({clip, radius = 0}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = f / fps;
  let s = 1, ox = 0.5, oy = 0.5;
  for (const z of clip.zooms ?? []) {
    const ease = {...clamp, easing: Easing.bezier(0.65, 0, 0.35, 1)};
    const p = Math.min(interpolate(t, [z.at, z.at + 0.6], [0, 1], ease), interpolate(t, [z.until - 0.6, z.until], [1, 0], ease));
    if (p > 0) { s = 1 + (z.scale - 1) * p; ox = 0.5 + (z.x - 0.5) * p; oy = 0.5 + (z.y - 0.5) * p; }
  }
  const style: React.CSSProperties = {width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${s})`, transformOrigin: `${ox * 100}% ${oy * 100}%`};
  const src = staticFile(clip.src);
  return (
    <AbsoluteFill style={{overflow: 'hidden', borderRadius: radius, background: C.deep}}>
      {isImg(clip.src) ? <Img src={src} style={style} /> : <OffthreadVideo src={src} style={style} startFrom={Math.round((clip.startFrom ?? 0) * fps)} />}
    </AbsoluteFill>
  );
};

// Word-by-word captions, up to 3 words a line; the word being spoken is rose.
export const Captions: React.FC<{words: Word[]; size: number; skipBefore?: number}> = ({words, size, skipBefore = 0}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = f / fps;
  if (t < skipBefore) return null;
  const groups: Word[][] = [];
  let g: Word[] = [];
  words.forEach((w, i) => {
    g.push(w);
    const gap = i < words.length - 1 ? words[i + 1][0] - w[1] : 9;
    if (/[.,?!]$/.test(w[2]) || g.length === 3 || gap > 0.45 || i === words.length - 1) { groups.push(g); g = []; }
  });
  const cur = groups.find((gr, i) => t >= gr[0][0] - 0.05 && t < Math.min(groups[i + 1]?.[0][0] ?? 1e9, gr[gr.length - 1][1] + 0.5));
  if (!cur) return null;
  const p = interpolate(t, [cur[0][0] - 0.05, cur[0][0] + 0.12], [0, 1], clamp);
  return (
    <div style={{textAlign: 'center', opacity: p, transform: `translateY(${(1 - p) * 14}px)`}}>
      {cur.map((w, i) => {
        const on = t >= w[0] - 0.03, now = on && t < w[1] + 0.1;
        return <span key={i} style={{fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.15, margin: `0 ${size * 0.18}px`, display: 'inline-block', color: now ? C.rose : on ? C.ink : 'rgba(255,255,255,.45)', textShadow: '0 6px 24px rgba(0,0,0,.8)'}}>{w[2].replace(/[.,]$/, '')}</span>;
      })}
    </div>
  );
};

// Round corner bubble for the AI avatar clip (HeyGen export). Optional.
export const Avatar: React.FC<{src?: string; size: number; style?: React.CSSProperties}> = ({src, size, style}) => {
  if (!src) return null;
  return (
    <div style={{position: 'absolute', width: size, height: size, borderRadius: size, overflow: 'hidden', border: `6px solid ${C.rose}`, boxShadow: '0 20px 50px rgba(0,0,0,.5)', ...style}}>
      <OffthreadVideo src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
    </div>
  );
};
