// The venue has already selected a line, its speaker and its audience.
// Only a new line costs work. The animation clock drives the rest.
import type { Npc } from './crowd';
import type { Social } from './social';

type Room = Pick<Social,'npc'|'bodyOf'|'present'>;
export function guestLine(room: Room, id: number, text: string, seconds: number, now: number) {
  const speaker = room.npc(id);
  if (!speaker || speaker.mode !== 'live') return;
  const group = speaker.grp;
  // Caption duration includes reading time. A short answer shouldn't
  // leave its author's mouth moving over the next person's reply.
  const span = Math.min(seconds, .68 + text.length * .065,
    group?.speaker === id && group.turnT > 0 ? group.turnT : Infinity);
  if (!(span > 0)) return;
  const person = room.bodyOf(id);
  if (person) {
    person.say(text,span);
    speaker.sayTill = now + span;
  }
  // A companion with a drawn body can still hear a card speaking.
  // No need to instantiate a hidden face or animate a vacant seat.
  if (!group || !room.present(group,id)) return;
  for (const other of group.members) {
    if (other <= 0 || other === id || !room.present(group,other)) continue;
    room.bodyOf(other)?.hear?.(span);
  }
}

function canWave(n: Npc) {
  return n.mode === 'live' && n.shownP && n.p === n.shownP && !n.path &&
    !n.exit && !n.clip && !n.partying && !n.fan && !n.hand.drink && !n.hand.food &&
    !n.p.seated?.() && !n.p.rising?.();
}

// The Greeter turns heads before calling this. Keep seated hands on
// the table and leave the free arm alone if the other one is in use.
export function welcome(by: Npc, partner: Npc | null, reduced: boolean) {
  if (reduced) return;
  if (canWave(by)) by.p!.gesture?.(by.id % 2 ? 'small-wave' : 'wave');
  if (partner && canWave(partner)) {
    const lag = .34 + (partner.id % 6) * .074;
    partner.p!.gesture?.('lazy-wave',lag);
  }
}
