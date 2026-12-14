import type { Result } from '../game/Game';

// Use the completed run's snapshot. A personal challenge never becomes a fourth
// scored goal, affects the board or carries progress into the next run.
export function pursuitResult(run: Pick<Result, 'mode' | 'pursuit' | 'streetGoal' | 'overtakes'> | null) {
  if (run?.mode !== 'survival' || !run.pursuit || run.streetGoal) return null;
  const p = run.pursuit;
  const elapsed = Math.floor(p.time / 60) + ':' + String(Math.floor(p.time % 60)).padStart(2, '0');
  const complete = p.goals === 3;
  return {
    ...p, elapsed, complete,
    target: complete ? `${(run.overtakes + 1).toLocaleString('en-US')} clean passes` : p.goal,
  };
}
