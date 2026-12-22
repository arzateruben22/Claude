export const meta = {
  name: 'three-trailers-plans',
  description: 'Pre-production for three trailers in three styles (After Dark, Heat 5, Friday Night in OC): a director per trailer writes the beat map, shot list, captions and capture definitions from the real tools and audio; one critic checks all three; each director fixes. No captures yet',
  phases: [
    { title: 'Direct', detail: 'one director per trailer' },
    { title: 'Critic', detail: 'one hard look at all three' },
    { title: 'Fix', detail: 'each director fixes their plan' },
  ],
}

const ROOT = '/home/user/Claude/top-speed-ultra'
const OUT = ROOT + '/control/trailers-2026-12-21'
const S = '/tmp/claude-0/s/578810119474/scratchpad/trailers'

const COMMON = `
## Ground rules

- Pre-production only: run NO browser, NO build and NO capture (the machine is busy; captures happen tonight). Change no game code. Write only inside your own folder \`${OUT}/<your trailer's folder>/\`; scratch files in \`${S}/<your trailer's folder>/\`. Do not run git commands that change anything.
- Read first: the brief \`${ROOT}/owner-refs/briefs/trailers-three-styles-2026-12-21.md\` (the owner's words, the three styles, the rules: all bind). Then the tools: \`${ROOT}/tools/trailer/capture.mjs\`, \`shots.mjs\`, \`cut_v60.py\`, \`narrate.py\`, \`lower-thirds.mjs\`; and the paused promo work on another branch, which has the vertical tools and a worked plan: \`git -C /home/user/Claude show claude/trailer-promo-2026-12-16:top-speed-ultra/control/trailer-promo-2026-12-16/PLAN.md\` and the same branch's \`top-speed-ultra/tools/trailer/capture.mjs\`, \`shots.mjs\`, \`promo-captions.mjs\`, \`cut_promo.py\`. Reuse them; do not invent a second toolchain.
- What the game can show is what its code can do. Before you plan a shot, find the hook that makes it possible (\`window.__game\`: \`setCam\`, \`navigateTo\`, \`fastForward\`, \`cineShot\`, the Anaheim start, Pursuit's heat; the walking pages' \`window.__onfoot\` hooks) in \`${ROOT}/src\` and \`${ROOT}/tests\`, and name it with file and line. If a shot needs a hook that does not exist, either replace the shot or write down exactly what small hook is needed.
- Work that merges tonight and may be shown (branches you can read with \`git show <branch>:<path>\`): \`claude/anaheim-neon3-2026-12-21\` (neon streets), \`claude/getout-doors-2026-12-21\` (car doors open, Get out and Drive on), \`claude/chad-look-2026-12-21\` and \`claude/chad-fans-2026-12-21\` (Chad's suit and sunglasses, the Fan Club emote; brief \`${ROOT}/owner-refs/briefs/chad-fans-2026-12-21.md\`), \`claude/cops-robbers-2026-12-21\` (the third mode; brief \`${ROOT}/owner-refs/briefs/cops-and-robbers-2026-12-21.md\`), glass chat boxes (brief \`${ROOT}/owner-refs/briefs/chat-glass-2026-12-21.md\`). Mark every shot that depends on one, and give a fallback shot from today's build.
- Look at real frames before you choose angles: \`${ROOT}/control/\` has hundreds (for example \`control/gfx/anaheim-neon2/final/\`, \`control/gfx/banners-2026-12-21/captures/\`, \`control/onfoot/\`, \`control/trailer-v60-2026-12-14/sheet-trailer-2fps.jpg\`); open them with the Read tool.
- Audio facts are measured, not guessed: decode with \`ffmpeg\` to WAV and find beats and hits with Python (numpy; write the onset detection yourself if no library is there). Say how you measured.
- Capture cost: this machine renders with software, several seconds a frame for a full scene at 1080p on the Ultra setting. Plan for at most 750 captured frames in your trailer; reuse a capture in two shots where the cut allows; hold no shot longer than it earns.
- Never invent a result. Final messages are read by a coordinator: plain, short, facts first.
`

const DELIVER = (dir) => `
## Deliver in \`${OUT}/${dir}/\`

1. \`PLAN.md\`: the idea in three sentences; the first two seconds, described frame by frame; the beat map; a shot table (number, start and end in seconds and frames, what is seen, the camera and its move, the hook and file that make it possible, the graphics setting, time of day and weather, which merge it depends on, the fallback); every word on screen with its time and place; every sound with its time; the end card; total captured frames; what could go wrong.
2. \`shots.mjs\`: the shot definitions in the exact form \`capture.mjs\` takes (the vertical form for 9:16), ready to append to \`tools/trailer/shots.mjs\`, with a comment on each.
3. \`captions.json\`: every caption or bubble (id, text, start and end frame, position, style).
4. \`cut.json\`: the edit decision list (shot id, in and out frames, speed changes, transitions, audio cues with times and levels) that a cut script can follow.
5. \`post.md\`: three captions and one description for posting this trailer, with hashtags, honest and without a claim the game cannot keep.

Your final message: the idea in two sentences, the number of captured frames, which shots depend on which merge, and any hook that is missing.`

const T = [
  { dir: 't1-after-dark', label: 'T1 After Dark', style: `You direct **T1 "After Dark"**, the movie trailer: 16:9, about 30 seconds, slow, wide and moody, one narrator, at most five short title cards.

Its score is the owner's: \`${ROOT}/owner-refs/audio/trailer-2026-12-14/elevenlabs-score-2026-12-14.mp3\` (30 s, about 120 BPM: quiet open, build, a break at about 16 s, the hit at about 18 s, a long tail) and his narrator \`elevenlabs-narrator-2026-12-14.mp3\` (six lines; where each sits is in \`tools/trailer/narrate.py\`). Verify both by measuring.

Think like a cinematographer: one idea a shot, foreground against depth, slow camera moves that start before the cut and end after it, light as the subject (rain, neon, wet road, dusk), silence used on purpose, and the car held back: a tail light, a wheel, a silhouette, then the reveal on the hit. It must not look like the earlier trailer (\`control/trailer-v60-2026-12-14/\`): look at its sheet and do something else.` },
  { dir: 't2-heat-5', label: 'T2 Heat 5', style: `You direct **T2 "Heat 5"**, the hype edit for Shorts, Reels and TikTok: 9:16, 20 to 24 seconds, cut on the beat, big moving words, never still.

Choose the track by measuring both: \`${ROOT}/owner-refs/audio/pursuit-music-2026-12-07/shadow-circuit.mp4\` (or \`shadow-briefing.mp4\`) and \`${ROOT}/owner-refs/audio/trailer-2026-12-06/Midnight_Runout_2026-12-07T044630.mp4\`: tempo, the best 20 to 24 second stretch, where it drops.

Think like the best short-form editor: the hook is an action, not a logo (a patrol car's lights filling the frame, a gap closing at 200 mph); each shot answers "what happens next"; Heat 1, 2, 3, 4, 5 is a ladder the viewer climbs with rising speed, louder sound and faster cuts; one beat of stillness before the last hit; punch-ins, speed ramps, a whip or two, but every word readable on a phone; the end loops back into the first frame so the clip replays. Show what the player does: the near miss, the pickup and its power, the speed floor rising, the bag stolen in Cops and Robbers, the escape.` },
  { dir: 't3-friday-night', label: 'T3 Friday Night in OC', style: `You direct **T3 "Friday Night in OC"**, the character comedy: 9:16, 30 to 36 seconds, a tiny story with a beginning, a turn and a punchline, told with the game's own characters, speech bubbles and places.

The story to build on: Friday night, neon Anaheim. Chad (sunglasses, double-breasted suit) rolls up; the doors go up; he touches his sunglasses; four to seven women with heart eyes run over ("OMGGGG can I get a picture?!"); flashes. Inside, the party guest dances up to absolutely everyone; someone answers Chad with something deadpan; the bar cheers at the screens. Then a siren outside, everyone turns, a beat of silence, "Alright, gotta run", and he is in the car with Heat 1 behind him. Improve it: the timing of the jokes is everything, the bubbles must be readable (at least 1.2 seconds each), and it must be funny with the sound off.

Its music is the game's own: "Halftime Strut" and "Patio Lights" are synthesized by \`${ROOT}/src/onfoot/engine/venue-music.ts\` in Web Audio; say exactly how the cut gets them as WAV (for example an offline render in a page, or a port of the score to numpy), and what plays when.` },
]

const NOTES = {
  type: 'object',
  properties: {
    plans: { type: 'array', items: { type: 'object', properties: {
      trailer: { type: 'string', enum: ['t1-after-dark', 't2-heat-5', 't3-friday-night'] },
      score: { type: 'number', description: '1-10: would a stranger stop scrolling and watch to the end' },
      notes: { type: 'array', items: { type: 'object', properties: {
        severity: { type: 'string', enum: ['must', 'should'] }, where: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' },
      }, required: ['severity', 'where', 'problem', 'fix'] } },
    }, required: ['trailer', 'score', 'notes'] } },
    sameness: { type: 'string' },
    captureOrder: { type: 'array', items: { type: 'string' } },
  },
  required: ['plans', 'sameness', 'captureOrder'],
}

phase('Direct')
const drafts = await parallel(T.map((t) => () => agent(`${t.style}
${COMMON}
${DELIVER(t.dir)}`, { label: `direct ${t.label}`, phase: 'Direct' })))

phase('Critic')
const crit = await agent(`You are the critic for three trailers of one phone game, planned by three directors. Be the hardest viewer in the room: a stranger with a thumb on the screen, and the game's owner, who asked for "3 different style trailers" and has said of weak work "wtf was that".
${COMMON}
Read the three plans: \`${OUT}/t1-after-dark/\`, \`${OUT}/t2-heat-5/\`, \`${OUT}/t3-friday-night/\` (PLAN.md, shots.mjs, captions.json, cut.json, post.md). Write nothing.

Judge:
1. The first two seconds of each: would you keep watching? The last two: do you want the game?
2. Are the three really three styles, or one style with three songs? Name every shot, angle or caption that two of them share.
3. Can every shot be captured: does the named hook exist and do what the plan says (check it in the code), is the shot definition valid for \`capture.mjs\`, is anything framed that will look bad in this engine (faces too close, empty road, a dark car on a dark road, a crowd too thin)?
4. Rules: anything the brief forbids; any claim the game can't keep; any word outside the safe area; any bubble or caption too short to read (words divided by 3 a second, at least 1.2 s).
5. Timing: do cuts and hits fall where the audio really hits (measure again, don't trust)?
6. The order in which the shots should be captured so that the ones waiting for no merge go first.`, { label: 'critic', phase: 'Critic', schema: NOTES })

phase('Fix')
const fixes = await parallel(T.map((t) => () => {
  const mine = crit && crit.plans.find((p) => p.trailer === t.dir)
  if (!mine) return Promise.resolve('no notes (the critic did not return)')
  return agent(`${t.style}
${COMMON}
You planned this trailer; your files are in \`${OUT}/${t.dir}/\`. The critic scored it ${mine.score}/10. Notes:

${JSON.stringify(mine.notes, null, 1)}

On all three together: ${crit.sameness}

Fix every \`must\`, and each \`should\` unless it makes the trailer worse (say why). Where a note is wrong, prove it. Update every file so the five agree with each other.
${DELIVER(t.dir)}`, { label: `fix ${t.label}`, model: 'opus', phase: 'Fix' })
}))
return { drafts, critic: crit, fixes }
