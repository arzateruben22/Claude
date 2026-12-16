// Free text (owner, 2026-12-08 ~2:25 PM PT: "Make their be a free text button as well too"; owner-refs/DECISIONS.md).
// A chat button on the HUD (the foot, between My car and the view) and a "Say something" row in a person's sheet open a
// one-line box (80 characters at most; Enter sends, Escape or the X cancels). The box sits on the visual viewport's
// bottom edge, so a phone's keyboard pushes it up rather than covering it, and the speech bubbles stay above it.
// Your line goes up as your own speech bubble (speech.ts, read out by its live region); someone near you answers about
// 0.8 s later with a short written line picked by simple keyword buckets (a greeting, drinks, the game on the screens,
// a joke, a compliment, a question, goodbye, a friendly fallback). Not an AI and no network: every line is written here.
// A small word filter masks a short list of slurs and profanity with ***, and a 1.5 s cooldown stops spamming.
// Single-player: nobody else sees it; the people who answer are simulated.

export const CHAT_MAX = 80;
export const CHAT_COOLDOWN_S = 1.5;
export const REPLY_DELAY_S = 0.8;

// the masked list, kept encoded so the source doesn't spell it out (base64 of a comma-separated list of word starts:
// each masked as a whole word, with a few plain endings: -s, -ing, -ed, -er)
const MASK = atob('ZnVjayxzaGl0LGJpdGNoLGN1bnQsYXNzaG9sZSxiYXN0YXJkLHNsdXQsd2hvcmUsbmlnZ2VyLG5pZ2dhLGZhZ2dvdCxmYWcscmV0YXJkLGRpY2toZWFkLG1vdGhlcmZ1Y2sscHVzc3ksc3BpYyxjaGluayx3ZXRiYWNrLGtpa2UsdHJhbm55').split(',');
const MASK_RE = new RegExp(`\\b(${MASK.join('|')})(s|es|ing|in|ed|er|ers|ty|z)?\\b`, 'gi');
/** the line with every masked word as *** (and whether anything was masked) */
export function maskLine(text: string) { let n = 0; const out = text.replace(MASK_RE, () => { n++; return '***'; }); return { text: out, masked: n }; }

export type Bucket = 'greeting' | 'drinks' | 'game' | 'joke' | 'compliment' | 'question' | 'goodbye' | 'fallback' | 'insult' | 'rude' | 'car' | 'thanks';
// (owner, 2026-12-15: "They should be able to converse and rebuttal like an actual person ... if I say 'you look dumb'
// the npc should say something like 'that just sounds like a hater talking am I right guys?' And if I say something like
// 'f*** you' it'll say something like 'get a load of this guy'") a line with a masked word (***) is 'rude', a put-down
// aimed at them is 'insult': both get a playful comeback, never a swear back. Checked before every other topic.
const RUDE = /\*\*\*/;
const INSULT = /\b(you|you'?re|youre|ur|u r|you look|you are|your (face|outfit|shirt|hair|car)|this place|y'?all)\b.*\b(dumb|stupid|ugly|idiot|idiotic|loser|lame|trash|garbage|weird|annoying|clown|boring|corny|mid|broke|cringe|wack|whack|smell|stink|suck|sucks|dork|nerd|goofy|bum|fake)\b|\b(shut up|go away|nobody likes you|hate you|i hate (this|it|y'?all)|get lost|beat it|you suck|loser|idiot|clown)\b/i;
const WORDS: [Bucket, RegExp][] = [
  ['thanks', /\b(thanks|thank you|thx|ty|appreciate (it|you)|cheers mate)\b/i],
  ['car', /\b(car|cars|ride|whip|drive|drove|driving|fast|speed|mph|hypercar|freeway|race|racing|rossini|tempesta|folata|vela)\b/i],
  ['goodbye', /\b(bye|goodbye|good night|goodnight|see (ya|you)|later|gotta go|heading out|take care|night night)\b/i],
  ['game', /\b(game|games|score|scores|scored|match|tv|tvs|screen|screens|team|teams|goal|goals|win|winning|won|losing|lost|playing|sports?|ref|kick|half|halftime|quarter|league|fans?|watch|watching)\b/i],
  ['drinks', /\b(drinks?|beers?|order|orders|bar|thirsty|cocktails?|soda|water|round|rounds|cheers|menu|food|wings|nachos|hungry|eat)\b/i],
  ['joke', /\b(lol|lmao|haha+|hehe|joke|jokes|funny|kidding|laugh)\b|😂|🤣/i],
  ['compliment', /\b(nice|cool|love|great|awesome|amazing|looking good|like your|great outfit|good vibes|fun place|best)\b/i],
  ['greeting', /\b(hi|hey|heya|hello|yo|sup|howdy|hiya|evening|morning|afternoon|what'?s up|wassup|how are you|how'?s it going)\b/i],
];
/** which bucket a line falls in: a topic first (the game, drinks, a joke, a compliment), then goodbye, a greeting, a
 *  question (ends with "?"), else the friendly fallback */
export function bucketOf(text: string): Bucket {
  const t = text.trim();
  if (RUDE.test(t)) return 'rude';
  if (INSULT.test(t)) return 'insult';
  for (const [b, re] of WORDS) if (b !== 'goodbye' && b !== 'greeting' && b !== 'thanks' && re.test(t)) return b;
  if (WORDS[0][1].test(t)) return 'thanks';
  if (WORDS.find(([b]) => b === 'goodbye')![1].test(t)) return 'goodbye';
  if (WORDS[WORDS.length - 1][1].test(t)) return 'greeting';
  if (/\?\s*$/.test(t)) return 'question';
  return 'fallback';
}
const LINES: Record<Bucket, string[]> = {
  greeting: ['Hey! Good to see you.', 'Oh hey, how\'s it going?', 'Hey there. Pull up a spot.', 'Hi! Busy one tonight, huh?', 'Hey hey. You just get here?'],
  drinks: ['The bar\'s at the west end. They\'re quick tonight.', 'I\'d grab something cold, honestly.', 'Their lemonade is underrated.', 'Next round\'s on whoever wins darts.', 'Get the wings while the kitchen\'s calm.'],
  game: ['Tight one so far. Keep an eye on the big screen.', 'It\'s close. Everyone\'s holding their breath.', 'Can\'t call it yet. Second half will tell.', 'They\'ve looked sharp tonight.', 'I just want one more goal before the half.'],
  joke: ['Ha! Okay, that got me.', 'Haha, you\'re trouble.', 'Stop, I\'m going to spill my drink.', 'Ha, good one.', 'That\'s terrible. I love it.'],
  compliment: ['Aw, thanks! Right back at you.', 'That\'s kind of you.', 'Appreciate that. Good energy here tonight.', 'Thanks! You\'re not so bad yourself.'],
  question: ['Hmm, good question. Ask the bartender?', 'Honestly? No idea. But I\'m curious too.', 'I think so? Don\'t quote me.', 'Ask me again after this match.', 'Ha, depends who you ask.'],
  goodbye: ['See you around!', 'Take care, drive safe.', 'Later! Good seeing you.', 'Night! Come back soon.'],
  fallback: ['Ha, fair enough.', 'Right? This place is great.', 'For real.', 'I hear you.', 'Totally.', 'Ha, you might be onto something.'],
  insult: ['That just sounds like a hater talking. Am I right, guys?', 'Wow. Did you practise that one in the car?', 'Okay, critic. Noted, and ignored.', 'Somebody\'s grumpy. Get this person some wings.', 'Ha. Rough day, huh?', 'Bold words from someone who just walked in.'],
  rude: ['Get a load of this guy.', 'Whoa. Somebody get them a water.', 'Yikes. We keep it friendly in here.', 'Ha! Did everyone hear that?', 'Alright, tough guy. Easy.', 'Okay, someone\'s had a long day.'],
  car: ['Saw you pull in. That thing\'s quick.', 'You drove? Parking out back is the move.', 'I\'d trade my ride for yours in a heartbeat.', 'The 57 at night is the best drive in the county.'],
  thanks: ['Anytime.', 'Of course! Enjoy your night.', 'No problem at all.', 'You got it.'],
};
/** the guard's own lines (he's working: short and polite) */
const GUARD_LINES: Record<Bucket, string[]> = {
  greeting: ['Evening. Have a good one.', 'Hey. Enjoy your night.'],
  drinks: ['Bar\'s inside at the far end.', 'Drink responsibly in there.'],
  game: ['Can hear the crowd from out here. Must be close.', 'Haven\'t seen it, I\'m on the door.'],
  joke: ['Ha. Okay, that\'s a good one.', 'Heh. Don\'t tell my boss I laughed.'],
  compliment: ['Appreciate it.', 'Thanks. You too.'],
  question: ['Ask the staff inside, they\'ll sort you out.', 'Not sure. Ask at the bar.'],
  goodbye: ['Get home safe.', 'Night. Take care.'],
  fallback: ['Mm-hm.', 'Keep it friendly in there.', 'All good.'],
  insult: ['Heard worse on a Tuesday. Keep it moving.', 'Uh-huh. Have a good night, friend.'],
  rude: ['Language. Keep it friendly or keep walking.', 'Easy. Last friendly warning.'],
  car: ['Parking\'s out back. Don\'t block the gate.', 'Nice ride. Don\'t leave it in the red zone.'],
  thanks: ['Anytime.', 'You\'re welcome. Enjoy.'],
};
export type ReplyLines = Record<Bucket, string[]>;
export class Replies {
  private k: Record<string, number> = {};
  /** the venue's own lines (the bar's by default; Diamond Boulevard passes its own, lot57/talk.ts TYPED) */
  constructor(private lines: ReplyLines = LINES) {}
  /** a reply for a line, by its bucket, taking the bucket's lines in turn (no repeat until each has been used) */
  pick(text: string, guard = false) {
    const b = bucketOf(text), list = (guard ? GUARD_LINES : this.lines)[b], key = (guard ? 'g:' : '') + b;
    const i = (this.k[key] ?? 0) % list.length; this.k[key] = i + 1;
    return { bucket: b, line: list[i] };
  }
}

/** the box: one line, Enter sends, Escape cancels; on the visual viewport's bottom edge (above a phone's keyboard) */
export class ChatBox {
  readonly el = document.getElementById('chatBox')!;
  readonly input = document.getElementById('chatInput') as HTMLInputElement;
  private send = document.getElementById('chatSend') as HTMLButtonElement;
  private count = document.getElementById('chatCount')!;
  private toEl = document.getElementById('chatTo')!;
  open = false;
  /** the top of the box (CSS pixels from the top of the layout viewport), for the speech bubbles' lower limit */
  top = 0;
  onSend: (text: string) => void = () => {};
  onClose: () => void = () => {};
  private vvBound = () => this.place();
  constructor() {
    this.input.maxLength = CHAT_MAX;
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); }
    });
    this.input.addEventListener('input', () => { this.count.textContent = `${this.input.value.length}/${CHAT_MAX}`; });
    this.send.addEventListener('click', () => this.submit());
    this.el.querySelector('[data-close]')!.addEventListener('click', () => this.close());
  }
  private submit() { const t = this.input.value.trim(); if (!t) { this.input.focus(); return; } this.input.value = ''; this.count.textContent = `0/${CHAT_MAX}`; this.onSend(t); this.close(); }
  /** open it, saying who hears you ("Say something to Maya", or "Say something") */
  show(to: string | null) {
    this.toEl.textContent = to ? `to ${to}` : 'to whoever\'s near';
    this.el.classList.add('on'); this.open = true; this.count.textContent = `${this.input.value.length}/${CHAT_MAX}`;
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', this.vvBound); vv.addEventListener('scroll', this.vvBound); }
    this.place();
    this.input.focus({ preventScroll: true });
  }
  close() {
    if (!this.open) return;
    this.el.classList.remove('on'); this.open = false;
    const vv = window.visualViewport;
    if (vv) { vv.removeEventListener('resize', this.vvBound); vv.removeEventListener('scroll', this.vvBound); }
    this.input.blur(); document.getElementById('view')?.focus({ preventScroll: true });
    this.onClose();
  }
  /** on the visual viewport's bottom: a phone's keyboard shrinks the visual viewport, the box rides up with it */
  place() {
    const vv = window.visualViewport;
    const kb = vv ? Math.max(0, innerHeight - (vv.height + vv.offsetTop)) : 0;
    this.el.style.setProperty('--kb', `${Math.round(kb)}px`);
    const r = this.el.getBoundingClientRect(); this.top = r.height > 0 ? Math.round(r.top) : innerHeight;
  }
  report() { const r = this.el.getBoundingClientRect(); return { open: this.open, value: this.input.value, max: this.input.maxLength, to: this.toEl.textContent, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], focus: document.activeElement === this.input, kb: this.el.style.getPropertyValue('--kb') }; }
}
