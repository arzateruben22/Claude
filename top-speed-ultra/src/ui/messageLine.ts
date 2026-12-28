// The one line of words in a drive, the last line of the top-left card (HUD.tsx .hud-msg; owner, 2026-12-27: "The message pop ups are a
// little distracting when playing, put those elsewhere"). It never wraps and never grows: words too long for it take turns, the
// title first, then its detail. No DOM here: tests/messages-off-road.mjs runs this under node.

/** `text` as the turns it takes in a line `width` wide: whole parts (" · "), then whole sentences, then words */
export function turns(text: string, width: number, measure: (s: string) => number): string[] {
  const fits = (s: string) => measure(s) <= width, out: string[] = [];
  if (!text || fits(text)) return [text];
  let line = '';
  const flush = () => { if (line) out.push(line); line = ''; };
  const add = (part: string, sep: string) => {
    const joined = line ? line + sep + part : part;
    if (fits(joined)) { line = joined; return true; }
    return false;
  };
  for (const part of text.split(' · ')) {
    if (add(part, ' · ')) continue;
    flush();
    if (add(part, '')) continue;
    for (const s of part.split(/(?<=[.:;!?]) /)) {
      if (add(s, ' ')) continue;
      flush();
      if (add(s, '')) continue;
      for (const w of s.split(' ')) if (!add(w, ' ')) { flush(); line = w; }     // (one word wider than the line is cut with dots: styles.css)
    }
  }
  flush();
  return out;
}
