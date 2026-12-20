// Quiet Hands brand: colours, fonts and small shared pieces used by both templates.
import React from 'react';
import {staticFile, continueRender, delayRender} from 'remotion';

export const C = {bg: '#1a0f1f', deep: '#140b18', ink: '#ffffff', soft: '#d9cfe2', rose: '#ff8fa3', dusk: '#8f7aa8'};
export const HANDLE = '@quiethands.build';
export const NAME = 'Quiet Hands';
export const FONT = '"Inter Tight", Inter, sans-serif';

const h = delayRender('fonts');
Promise.all(
  [300, 600, 800].map((w) => new FontFace('Inter Tight', `url(${staticFile(`inter-tight-latin-${w}-normal.woff2`)})`, {weight: String(w)}).load().then((f) => (document.fonts as unknown as Set<FontFace>).add(f))),
).then(() => continueRender(h));

// The mark: two keycaps, the left one lit. Hands on a keyboard, no face.
export const Mark: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 64 64">
    <rect x="4" y="14" width="26" height="36" rx="8" fill={C.rose} />
    <rect x="34" y="14" width="26" height="36" rx="8" fill="none" stroke={C.rose} strokeWidth="4" />
    <rect x="10" y="40" width="14" height="4" rx="2" fill={C.bg} />
    <rect x="40" y="40" width="14" height="4" rx="2" fill={C.rose} />
  </svg>
);

export const Wordmark: React.FC<{size: number}> = ({size}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: size * 0.4}}>
    <Mark size={size * 1.3} />
    <span style={{fontFamily: FONT, fontWeight: 300, fontSize: size, color: C.ink, letterSpacing: '-0.02em'}}>
      quiet <b style={{fontWeight: 800}}>hands</b>
    </span>
  </div>
);
