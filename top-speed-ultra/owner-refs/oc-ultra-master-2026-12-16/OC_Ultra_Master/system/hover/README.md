# Hover appearance study

Both concepts can share this optional local effect. Apply the absolute lift and nose angle only to a separate visual shell. Keep the original car, seat positions, camera, collision, road rules, handling and rewards unchanged. No flight or obstacle bypass. Use the stock appearance whenever `shell` is false.

```js
import { hoverPose } from './hover.mjs';
const pose = hoverPose({
  scene:'private-garage', camera:'preview', parked:true, enabled:true,
  clearanceOK:true, doorsSafe:true, competitive:false, reducedMotion:false,
  skip:false, elapsedMs:420
});
```

Use monotonic milliseconds from one deliberate preview or arrival. Keep skip latched through the event. In third person use `camera:'third-person'` and a trusted `equipped:true`. A parked `social` arrival needs `consented:true`. Normal `free-roam` requires `clearRoad:true` and holds a steady 16 cm offset. Check the entire 18 cm rise and one degree pitch envelope before display. Set `doorsSafe:false` immediately on entry, exit or door movement. Never wait for an animation. If the model cannot keep glazing, occupants, camera and road clear, disable the shell.

Run `node --test hover.test.mjs`. Rendering and fit still need in-game verification.
