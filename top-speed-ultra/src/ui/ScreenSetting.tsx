// Settings > HUD & Map > Screen (owner, 2026-12-22), on a touch device: which way the game is held. The line under it
// says what the choice does on this device (turn.ts): most phones' browsers can't hold the screen, and it says so.
import { Seg } from './controls';
import type { ScreenHold } from '../game/settings';
import { useHoldWords } from './turn';

export function ScreenSetting({ value, onChange }: { value: ScreenHold; onChange: (v: ScreenHold) => void }) {
  const words = useHoldWords(value);
  return (
    <div className="field"><label>Screen</label>
      <Seg label="Screen" value={value} options={['auto', 'vertical', 'sideways'] as ScreenHold[]} labels={(v) => ({ auto: 'Auto', vertical: 'Vertical', sideways: 'Sideways' })[v]} onChange={onChange} />
      <p className="help" id="screen-note" aria-live="polite">{words}</p></div>
  );
}
