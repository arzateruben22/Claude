// The rows under the character on the Driver tab: who you are in numbers, and the pages about you.
import type { Game } from '../../game/Game';
import { levelOf } from '../../game/profile';
import { HYPERCAR_MYSTERY } from '../../game/mystery';

export function DriverRows({ game, onProfile, onGoals, onBoard, onShowcase }: { game: Game; onProfile: () => void; onGoals: () => void; onBoard: () => void; onShowcase: () => void }) {
  const p = game.profile.p;
  const row = (name: string, sub: string, val: string, go: () => void, key: string) => (
    <button type="button" className="nx-link" data-row={key} onClick={go}><span><b>{name}</b>{sub && <small>{sub}</small>}</span><em>{val}</em></button>);
  return (
    <div className="nx-links">
      {row(p.username || 'Driver', 'Name, stats and achievements', `Level ${levelOf(p.xp)}`, onProfile, 'profile')}
      {row(HYPERCAR_MYSTERY ? 'Goals' : "Founders' Road and goals", HYPERCAR_MYSTERY ? 'Miles, daily goals, passport' : 'The free OC Hypercar, daily goals, passport', '', onGoals, 'goals')}
      {row('Best scores', '', '', onBoard, 'board')}
      {row('My card', 'Your car and driver on one picture', '', onShowcase, 'showcase')}
    </div>
  );
}
