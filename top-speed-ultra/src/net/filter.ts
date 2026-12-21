// The chat's text filter (proximity chat step 1). The owner's rule, 2026-11-16 ~7:45 PM PT (PROJECT_OC_HANDOFF.md,
// "Fable prompt: proximity text chat with AI NPCs"): "Any cuss words will be censored in traditional '***' on a level of
// 1-10 on how strict, at a level 6 / 10 will be censored for example 'ass' will be censored like 'a**' but the word 'butt'
// or 'buttocks' will be allowed"; and (2026-11-16 ~8:20 PM PT) "Slurs, hate and threats are blocked at every filter level".
//
// Our own word list, in tiers. A word is masked when the reader's strictness is at or above its tier:
//   always   threats (and the hate list, BLOCK_WORDS): the whole line is blocked, at every level (1 included)
//   2        the strongest swearing
//   4        ordinary swearing: "ass" is here, so level 6 masks it ("a**"), as the owner's example says
//   7        mild words (damn, hell, crap)
//   9        "butt" and the like: allowed at 6 as the owner said; only the strictest settings mask them
//   10       schoolyard insults (stupid, idiot, loser)
//   never    "buttocks" (the owner's example of a word that passes)
// Masking keeps the first letter: "ass" shows as "a**". Whole words only (with their plurals and -ing/-ed/-er forms), so
// "class", "bass", "assassin", "cocktail" and "hello" pass; stretched letters ("asss"), common look-alikes (@ $ 0 1 3 4 5 7)
// and spaced-out letters ("a s s") are caught.
//
// BLOCK_WORDS (slurs and hate terms) ships EMPTY in step 1: no such list is written into this repository by an agent.
// The owner picks a vetted list (or the online version's moderation service supplies one) and passes it to
// setBlockWords(); every level then blocks a line containing one. Threats are matched by pattern and blocked today.
//
// Sent lines are also stripped of links, email addresses, social handles and phone numbers (a 13+ game: no contact
// details), capped at MAX_LEN characters, and rate-limited (RateLimit). Each reader masks what arrives at their own
// strictness; online, the server runs the same filter before delivering (a modified client can't skip it there).

export const FILTER_DEFAULT = 6;
export const MAX_LEN = 120;
export const BLOCKED_LINE = '[message blocked]';

type Tier = 2 | 4 | 7 | 9 | 10;
interface Entry { tier: Tier; suffixes: readonly string[] }
const STD = ['s', 'es', 'ed', 'er', 'ers', 'ing', 'in', 'y'] as const;
const e = (tier: Tier, suffixes: readonly string[] = STD): Entry => ({ tier, suffixes });

// the tiers (keys are already in the matching form: lower case, no accents)
const WORDS: Record<string, Entry> = {
  // 2: the strongest
  fuck: e(2), fuckin: e(2, []), motherfucker: e(2, ['s']), fck: e(2), shit: e(2, ['s', 'ty', 'ting', 'ted', 'ter']), bullshit: e(2), cunt: e(2, ['s']),
  // 4: ordinary swearing (the owner's "ass")
  ass: e(4, ['es']), asshole: e(4, ['s']), jackass: e(4, ['es']), dumbass: e(4, ['es']), smartass: e(4, ['es']), badass: e(4, ['es']),
  bitch: e(4, ['es', 'ing', 'y']), bastard: e(4, ['s']), dick: e(4, ['s', 'head', 'heads']), piss: e(4, ['ed', 'es', 'ing']), prick: e(4, ['s']),
  cock: e(4, ['s']), douche: e(4, ['s', 'bag', 'bags']), wanker: e(4, ['s']), twat: e(4, ['s']), slut: e(4, ['s']), whore: e(4, ['s']),
  // 7: mild
  damn: e(7, ['ed', 'it']), dammit: e(7, []), hell: e(7, []), crap: e(7, ['s', 'py']), bloody: e(7, []), screw: e(7, ['ed']), sucks: e(7, []),
  // 9: allowed at 6 (the owner's example); masked only at the strictest
  butt: e(9, ['s']), fart: e(9, ['s', 'ed', 'ing']), boob: e(9, ['s']), poop: e(9, ['s', 'y']),
  // 10: schoolyard insults
  stupid: e(10, []), idiot: e(10, ['s']), loser: e(10, ['s']), dumb: e(10, []), moron: e(10, ['s']),
};
// passes at every level (the owner's own example), whatever the list above would make of it
const NEVER = new Set(['buttocks', 'class', 'bass', 'pass', 'grass', 'glass', 'assassin', 'hello', 'shell', 'cocktail', 'scunthorpe', 'dickens']);

// slurs and hate terms: blocked at every level. Empty in step 1 (see the header); setBlockWords fills it.
let BLOCK_WORDS = new Set<string>();
export function setBlockWords(list: readonly string[]) { BLOCK_WORDS = new Set(list.map((w) => norm(w)).filter(Boolean)); }
export const blockWordCount = () => BLOCK_WORDS.size;

// threats, blocked at every level (a game context keeps "you killed it", "that drift killed": only aimed threats match)
const THREATS: RegExp[] = [
  /\b(?:i ?(?:'|’)?ll|i will|i'm gonna|im gonna|i am going to|gonna|going to)\s+(?:kill|murder|shoot|stab|hurt|find)\s+(?:you|u|ya|your family)\b/i,
  /\bkill\s+(?:your ?self|urself|ur ?self)\b/i,
  /\bkys\b/i,
  /\bi know where (?:you|u) live\b/i,
];

// matching form: lower case, accents off, look-alikes to letters
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };
function norm(s: string): string {
  let t = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')   /* escapes, not the characters: a chunk read with the wrong charset made this a syntax error */.toLowerCase();
  t = t.replace(/[013457@$!]/g, (c) => LEET[c] ?? c);
  return t.replace(/[^a-z]/g, '');
}
const squeeze = (s: string) => s.replace(/(.)\1+/g, '$1');
const stretched = (s: string) => /(.)\1\1/.test(s);
// the squeezed form of every entry, for stretched spellings ("asssss", "fuuuck")
const SQUEEZED = new Map<string, string>();
for (const k of Object.keys(WORDS)) SQUEEZED.set(squeeze(k), k);

/** the entry a word belongs to (undefined: a clean word) */
function lookup(word: string): Entry | undefined {
  if (!word || NEVER.has(word)) return undefined;
  const hit = WORDS[word];
  if (hit) return hit;
  for (const [k, en] of Object.entries(WORDS)) {
    if (word.length > k.length && word.startsWith(k) && en.suffixes.includes(word.slice(k.length))) return en;
  }
  if (stretched(word)) { const k = SQUEEZED.get(squeeze(word)); if (k) return WORDS[k]; }
  return undefined;
}
const blockedWord = (word: string) => !!word && (BLOCK_WORDS.has(word) || (stretched(word) && [...BLOCK_WORDS].some((b) => squeeze(b) === squeeze(word))));

const starred = (s: string) => (s.length <= 1 ? s : s[0] + '*'.repeat(s.length - 1));
const clampLevel = (l: number) => Math.min(10, Math.max(1, Math.round(Number.isFinite(l) ? l : FILTER_DEFAULT)));

/** 'threat' or 'hate' when a line must be blocked at every level, '' otherwise */
export function blockedWhy(text: string): '' | 'threat' | 'hate' {
  if (THREATS.some((r) => r.test(text))) return 'threat';
  if (BLOCK_WORDS.size) {
    const tokens = text.split(/[^\p{L}\p{N}@$!]+/u).map(norm);
    if (tokens.some(blockedWord)) return 'hate';
    const spaced = text.replace(/[\s.\-_]+/g, '');
    if (blockedWord(norm(spaced))) return 'hate';
  }
  return '';
}

/** what a reader sees at strictness `level` (1..10): swearing at or under the level masked, a blocked line replaced */
export function mask(text: string, level: number = FILTER_DEFAULT): string {
  const L = clampLevel(level);
  if (blockedWhy(text)) return BLOCKED_LINE;
  // spaced-out letters first ("a s s", "f.u.c.k"): a run of single characters, joined and looked up
  let out = text.replace(/(^|[^\p{L}\p{N}])((?:[\p{L}@$0-9][ .\-_]){2,}[\p{L}@$0-9])(?=$|[^\p{L}\p{N}])/gu, (m, pre: string, run: string) => {
    const joined = run.replace(/[ .\-_]/g, ''), en = lookup(norm(joined));
    return en && L >= en.tier ? pre + starred(joined) : m;
  });
  out = out.replace(/[\p{L}\p{N}@$!*]+/gu, (tok) => {
    if (tok.includes('*')) return tok;                                   // already masked
    let end = tok.length; while (end > 1 && tok[end - 1] === '!') end--;   // "damn!": the "!" is punctuation
    const core = tok.slice(0, end), en = lookup(norm(core));
    return en && L >= en.tier ? starred(core) + tok.slice(end) : tok;
  });
  return out;
}

/** the sender's side: contact details out, invisible characters out, the length capped; `blocked` says the line must
 * not be sent at all (a threat, or a word on the block list) */
export interface Sanitised { text: string; removed: string[]; blocked: '' | 'threat' | 'hate'; cut: boolean }
export function sanitise(raw: string): Sanitised {
  const removed: string[] = [];
  let t = String(raw ?? '').normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '')
    .replace(/\s+/g, ' ').trim();
  const mark = (what: string) => { if (!removed.includes(what)) removed.push(what); };
  const sub = (re: RegExp, what: string, label: string) => { t = t.replace(re, () => { mark(what); return label; }); };
  sub(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, 'email', '[email removed]');
  sub(/\b(?:https?:\/\/|www\.)\S+/gi, 'link', '[link removed]');
  sub(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|gg|co|me|tv|app|dev|xyz|ly|us|uk|ca|info|biz|link|site|online|live|chat|tk|ru|cn)\b(?:\/\S*)?/gi, 'link', '[link removed]');
  t = t.replace(/(^|\s)@[\w.]{2,}/g, (_m, pre: string) => { mark('handle'); return pre + '[handle removed]'; });
  sub(/(?:\+?\d[\s\-.()]*){7,}\d?/g, 'phone', '[number removed] ');
  t = t.replace(/\s+/g, ' ').trim();
  let cut = false;
  if (t.length > MAX_LEN) { t = t.slice(0, MAX_LEN - 1).trimEnd() + '…'; cut = true; }
  return { text: t, removed, blocked: blockedWhy(t), cut };
}

/** a send-rate limit: a burst of BURST lines, then one every REFILL_MS, never two within GAP_MS */
export class RateLimit {
  static readonly BURST = 3;
  static readonly REFILL_MS = 2000;
  static readonly GAP_MS = 600;
  private tokens = RateLimit.BURST;
  private last = -1e9;
  private filled = 0;
  private now: () => number;
  constructor(now: () => number = () => performance.now()) { this.now = now; this.filled = now(); }
  /** 0 when a line may go now (and it is counted), otherwise how many ms to wait */
  take(): number {
    const t = this.now();
    this.tokens = Math.min(RateLimit.BURST, this.tokens + (t - this.filled) / RateLimit.REFILL_MS); this.filled = t;
    const gap = RateLimit.GAP_MS - (t - this.last);
    if (gap > 0) return Math.ceil(gap);
    if (this.tokens < 1) return Math.ceil((1 - this.tokens) * RateLimit.REFILL_MS);
    this.tokens -= 1; this.last = t;
    return 0;
  }
}
