import React from 'react';
import {Composition} from 'remotion';
import {QHShort, ShortProps, END_SECS} from './QHShort';
import {QHLong, LongProps, longFrames} from './QHLong';
import {QHBeats, BeatsProps, beatsFrames} from './QHBeats';
import './brand';

// Demo content: stills of the prompt pack stand in for a real screen recording.
// Swap clip.src for your recording in public/ (e.g. "rec/build-01.mp4").
const demoWords = (s: string, from: number, gap = 0.32): [number, number, string][] =>
  s.split(' ').map((w, i) => [from + i * gap, from + i * gap + gap - 0.04, w]);

const short: ShortProps = {
  clip: {src: 'demo/screen1.png', zooms: [{at: 3, until: 6.5, x: 0.25, y: 0.45, scale: 1.6}]},
  hook: 'This $0 button makes\nyour site look like $5k',
  hookSecs: 3,
  words: demoWords('One glass button on the hero. That is the whole trick. Here is the exact line I give Claude.', 3.1),
  seconds: 9,
  endLine: 'Full build on YouTube.\nComment PROMPTS.',
};

const long: LongProps = {
  chapters: [
    {title: 'The site we are building', seconds: 6, clip: {src: 'demo/screen1.png', zooms: [{at: 1.5, until: 5, x: 0.7, y: 0.5, scale: 1.4}]},
      words: demoWords('This is the site. Let me show you how Claude builds it.', 0.4)},
    {title: 'The 12 effects', seconds: 5, clip: {src: 'demo/screen2.png'}},
  ],
};

const roast: BeatsProps = {
  hook: 'I asked AI to\nroast my B-roll',
  hookSecs: 2.4,
  endLine: 'AI made my setup\n10x better.\nComment PROMPTS.',
  beats: [
    {src: 'roast/t1.mp4', seconds: 3.6, fill: false, label: 'Take 1', line: 'Usable as filler.\nNot your signature shot.'},
    {src: 'roast/t2.mp4', seconds: 3.6, fill: true, label: 'Take 2', line: '4K finally.\nThis one is usable.'},
    {src: 'roast/t3.mp4', seconds: 3.6, fill: true, label: 'Take 3', line: "It's tilted and\nthe screen's cut off."},
    {src: 'roast/t4.mp4', seconds: 3.6, fill: true, label: 'Take 4', line: 'As a hands shot:\ngood enough.'},
    {src: 'roast/t5.mp4', seconds: 4.6, fill: true, label: 'Take 5', line: 'Best one yet.'},
  ],
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="QHShort" component={QHShort} fps={30} width={1080} height={1920} durationInFrames={1} defaultProps={short}
      calculateMetadata={({props}) => ({durationInFrames: Math.round((props.seconds + END_SECS) * 30)})} />
    <Composition id="QHLong" component={QHLong} fps={30} width={1920} height={1080} durationInFrames={1} defaultProps={long}
      calculateMetadata={({props}) => ({durationInFrames: longFrames(props, 30)})} />
    <Composition id="QHRoast" component={QHBeats} fps={30} width={1080} height={1920} durationInFrames={1} defaultProps={roast}
      calculateMetadata={({props}) => ({durationInFrames: beatsFrames(props, 30)})} />
  </>
);
