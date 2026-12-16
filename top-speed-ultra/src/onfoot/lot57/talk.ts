// What people say when you join them (PROJECT_OC_ON_FOOT.md, "Talk": "Someone says a short line (shown as a
// caption); you get two reply chips and Leave. They answer, and after two or three exchanges they wrap up ('Good
// talking. Drive safe.') and go back to their own conversation. There's no story or branching beyond that.")
//
// Every line is ours: short and original. They never mention real businesses, real people, real events or live
// data. Tags: the time of day ('day' or 'night', from the simulated clock) and your car (from the game's profile on
// this device). Speech is never voiced: captions only.

export interface Exchange {
  /** what they say ({car} is your car's name) */
  line: string;
  /** your two replies */
  replies: [string, string];
  /** their answer to each */
  answers: [string, string];
  when?: 'day' | 'night';
}

export const OPENERS: Exchange[] = [
  { line: 'That your {car} out front? Clean.', replies: ['Thanks. Drove it in off the 57.', 'It cleans up okay.'], answers: ['The 57 at night is the best road in the county.', 'Okay, modest. I see you.'] },
  { line: "Best streak? Mine's like forty seconds over a hundred. Don't laugh.", replies: ["Not laughing. That's solid.", "I'll beat it tonight."], answers: ['Ha. I\'ll take it.', 'Big talk. Come back and tell us.'] },
  { line: 'Two Lane does the birria. Trust me.', replies: ["I'll grab some on the way out.", "Tacos or noodles, I can't pick."], answers: ["You won't regret it.", 'Tacos. Then noodles. Easy.'] },
  { line: "Is it bag toss or cornhole? We've been arguing for an hour.", replies: ['Bag toss. Final answer.', "Whoever's winning picks."], answers: ['See? Told you.', "Then it's bag toss. I'm winning."] },
  { line: 'Those light towers get me every time.', replies: ['Like a stadium that never switches off.', 'You can see them from the freeway.'], answers: ['Right? Every single time.', "That's how I find this place."], when: 'night' },
  { line: "Long week. First time I've stopped moving since Monday.", replies: ['Same. This helps.', 'You picked the right place.'], answers: ['It really does.', 'Every time.'] },
  { line: 'I park at the back so nobody dings it.', replies: ["Smart. I'm right by the gate.", "Worth the walk."], answers: ['Brave.', 'Every step.'] },
  { line: "Sun's out, lawn's open. Best time to be here.", replies: ['Hard to argue.', 'Wait till the lights come on.'], answers: ['Right?', 'Fair. Night is good too.'], when: 'day' },
  { line: 'You come here a lot?', replies: ['First time, actually.', "When I'm off the freeway."], answers: ['Welcome. Get the horchata cold brew.', "Same. It's on the way to everywhere."] },
  { line: 'The string lights do something to this place after dark.', replies: ['It feels like a porch.', 'Better than any sign.'], answers: ['A porch for two hundred people.', 'Ha. True.'], when: 'night' },
];

export const FOLLOWUPS: Exchange[] = [
  { line: 'What are you driving tonight, the {car}?', replies: ['Yep. Wouldn\'t swap it.', 'For now. Saving for the next one.'], answers: ['Respect.', "Aren't we all."] },
  { line: 'You heading back on the freeway after this?', replies: ['Long way home, probably.', 'Straight home. Early start.'], answers: ['The long way is the right way.', 'Responsible. Love that.'] },
  { line: 'Somebody here swears the 57 is faster than the 5 after nine.', replies: ['They\'re right.', 'Depends who\'s driving.'], answers: ['Told you!', 'Ha. Fair.'] },
  { line: 'Did you try the noodle truck yet?', replies: ['Not yet. Is it good?', 'Garlic noodles. Twice.'], answers: ['Get the garlic ones.', 'A person of taste.'] },
  { line: 'I keep saying one more round of bag toss.', replies: ['One more is never one.', 'Go on, I\'ll watch.'], answers: ["Exactly the problem.", 'Pressure!'] },
];

export const WRAPS = ['Good talking. Drive safe.', 'Nice meeting you. Drive safe.', 'Catch you around. Drive safe.'];
export const LATER = ['Later!', 'See you.', 'Take care.'];
/** what a group says when you walk up and stand in their circle */
export const HELLO = ['Hey!', 'Oh, hey.', 'Come on in.', 'Hi!'];

/** first names for the regulars (fictional people; nobody here is a real person) */
export const NAMES = ['Dani', 'Marco', 'Priya', 'Jules', 'Tomás', 'Kenji', 'Rosa', 'Andre', 'Lena', 'Sam', 'Noor', 'Eli'];

/** the game's own cars, by id (ours) */
export const CAR_NAMES: Record<string, string> = { 'rossini-gt': 'Rossini GT', 'rossini-brio': 'Folata', 'rossini-corsa': 'Tempesta', 'vela-e': 'Vela E', 'oc-hyper': 'OC Hypercar' };

/** pick an exchange that suits the clock, seeded (so a test can reproduce a conversation) */
export function pick(list: Exchange[], night: boolean, seed: number, not?: Exchange): Exchange {
  const ok = list.filter((e) => e !== not && (!e.when || (e.when === 'night') === night));
  return ok[Math.abs(seed) % ok.length];
}
export const fill = (s: string, car: string) => s.replace('{car}', CAR_NAMES[car] ?? 'car');

/** answers to a line you type yourself (owner, 2026-12-15: "add the text box to chat"), by the same keyword buckets as
 *  the sports bar's box (venues/sportsbar/chat.ts): written here, no AI, no network. Diamond Boulevard has food trucks,
 *  a lawn, bag toss and string lights, not a big screen, so 'game' answers about the games on the lawn. */
export const TYPED: Record<'greeting' | 'drinks' | 'game' | 'joke' | 'compliment' | 'question' | 'goodbye' | 'fallback' | 'insult' | 'rude' | 'car' | 'thanks', string[]> = {
  greeting: ['Hey! Glad you made it.', 'Oh hey, pull up a spot.', 'Hi! Good timing, the lawn just cleared.', 'Hey hey. You just get off the freeway?'],
  drinks: ['The horchata cold brew. Trust me.', 'Grab something cold from the bar by the gate.', 'Two Lane does the birria, if you\'re hungry.', 'Get the garlic noodles while the line is short.'],
  game: ['Bag toss is open. Loser buys the next round of churros.', 'We\'ve been playing bag toss for an hour. Want in?', 'I\'m two up. Don\'t tell them I said that.', 'Winner stays on. That\'s the rule.'],
  joke: ['Ha! Okay, that got me.', 'Haha, you\'re trouble.', 'Stop, I\'ll spill my drink.', 'That\'s terrible. I love it.'],
  compliment: ['Aw, thanks! Right back at you.', 'That\'s kind of you.', 'Appreciate that. Good vibes out here.', 'Thanks! You\'re not so bad yourself.'],
  question: ['Hmm, good question. Ask at the trucks?', 'Honestly? No idea. But now I\'m curious.', 'I think so? Don\'t quote me.', 'Ha, depends who you ask.'],
  goodbye: ['See you around! Drive safe.', 'Take care out there.', 'Later! Good seeing you.', 'Night! Come back soon.'],
  fallback: ['Ha, fair enough.', 'Right? This place is great.', 'For real.', 'I hear you.', 'Totally.'],
  // (owner, 2026-12-15) comebacks: playful, never a swear back
  insult: ['That just sounds like a hater talking. Am I right, guys?', 'Wow. Did you practise that one in the car?', 'Okay, critic. Noted, and ignored.', 'Somebody\'s hungry. Get this person some birria.', 'Ha. Rough day on the freeway?', 'Bold words from someone standing on our lawn.'],
  rude: ['Get a load of this guy.', 'Whoa. Somebody get them a horchata.', 'Yikes. We keep it friendly out here.', 'Ha! Did everyone hear that?', 'Alright, tough guy. Easy.', 'Okay, someone\'s had a long week.'],
  car: ['Saw you pull in. That thing\'s quick.', 'You drove in off the 57? Best road in the county.', 'I park at the back so nobody dings it.', 'I\'d trade rides with you in a heartbeat.'],
  thanks: ['Anytime.', 'Of course! Enjoy the lawn.', 'No problem at all.', 'You got it.'],
};
