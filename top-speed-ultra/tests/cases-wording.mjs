// One wording rule for the prize cases, for every test that reads their screens (review 2026-12-23): the word "guarantee" in any form,
// a counter, "by case N", "at most" and "sure to bring" all fail, except the approved plain statements that nothing is
// guaranteed and the sentence about old cases, which keep what they were issued with. Returns what is left over.
const APPROVED = [
  // (textContent joins neighbouring blocks without a space, so no word break is asked for around these)
  /no[- ]guarantees?(?!d)/gi, /guarantee\s*(<\/small><b>)?\s*none/gi,
  /no number of (new )?cases is sure to bring (it|her|any item)/gi, /\b(isn|aren)[’']t sure to bring any item/gi,
  /The (old case you hold is|\d+ old cases you hold are) sure to bring (the Tempesta and an Ultra item|the Tempesta|an Ultra item|an Epic item or better)\. Open (it|them) before you get more\./g,
];
const BAD = /.{0,40}(guarant|sure to bring|by case \d|at most|most it can take|counter \d|\d ?\/ ?(4|8|24)\b(?! ?\/)|\bmisses\b).{0,40}/gi;
export const promises = (text) => APPROVED.reduce((t, r) => t.replace(r, '·'), text.replace(/\s+/g, ' ')).match(BAD) ?? [];
