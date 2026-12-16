// Scripted example with an existing collection. This is not a probability simulation.
import { localDemo } from './bridge.mjs';

const rolls = [0, 1, 9000]; // Guaranteed Ultra, its second unowned item, then Epic.
const demo = localDemo({
  collection: { epicMisses: 0, ultraMisses: 23, credits: 0,
    owned: ['prism_garage_lighting', 'prism_street_set'] },
  drawInt: () => rolls.shift()
});
console.log('Scripted local account with both Epic items and 23 consecutive Ultra misses.');
const cases = [];
for (let slot = 1; slot <= 6; slot++) {
  const event = { type: 'goal', id: 'play:' + slot, season: 1, week: 1, day: 0,
    slot, expectedRevision: slot - 1 };
  const { issued } = demo.verifiedGoal(event);
  cases.push(...issued);
  if (issued.length) console.log('Goal', slot, 'issued', issued[0]);
  if (slot === 3) console.log('Retry issued cases', demo.verifiedGoal(event).issued.length);
}
const progress = demo.inspect().progression;
console.log('Weekly gems', progress.gems, '| Banked milestones', progress.banked);
const [first, second] = cases;
const firstPreview = demo.preview(first);
const stale = demo.preview(second);
const opening = demo.open(first, firstPreview);
console.log('Saved first reward', opening.receipt.itemId);
console.log('Retry returns the same item', demo.open(first, firstPreview).receipt.itemId);
try {
  demo.open(second, stale);
} catch (error) {
  if (!error.message.includes('Stale')) throw error;
  console.log('Refreshed stale preview after first case changed the collection.');
}
const bonus = demo.open(second, demo.preview(second));
console.log('Completed Epic tier bonus', bonus.receipt.creditsAwarded, 'Style Credits');
const order = demo.redeem('order:1', 'coastline_tee');
console.log('Chose', order.receipt.itemId, 'for', order.receipt.cost, 'Style Credits');
console.log('Style Credits remaining', demo.inspect().collection.credits);
