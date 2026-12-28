# Friday Night in OC

Chad mistakes the entire bar’s goal celebration for his own ovation, then discovers the police chasing him actually do want a photo.

**24 seconds, portrait.** Treat it like a thriller. Warm skin in the shade, amber edges, red and blue saved for the final chase. Let the looks do the work. Play the question over the wrong face. Keep the bottom quarter free of essential text.

| Seconds | Lens and action | Light, sound and the next question |
| --- | --- | --- |
| 0–0.7 | Slow push on Security. “Do you know who I am?” | Low sun under the canopy. A single bass note. Who’s asking? |
| 0.7–1.9 | Reverse on Chad in sunglasses | A tick and the reflection of the sky. He expects a yes. |
| 1.9–4.5 | The guard waits ten frames. “Not sure. Ask at the bar.” Cut back to Chad at 3.8. | Hold the doorway light and hang the music. Watch him take that literally. |
| 4.5–5.9 | Drift around a guest as she turns. “Wait. Is that Chad?” | Gold light. Beat and chatter come in. Someone finally knows him. |
| 5.9–8.5 | Reverse to his view of the crowd. “Can I get a picture?” | Phone screens against the bar lights. First shutter at 8.23. Is everyone here for him? |
| 8.5–9.6 | Wide across the floor from just below the screen | Match light falls across a crowd looking right at us. |
| 9.6–11.2 | Low push on the shades | Let the music peak, then cut every sound at 10.9. He’s ready for the ovation. |
| 11.2–12.3 | Cut to the actual TV goal | Green pitch. Cheer on the same frame. Now we know who scored. |
| 12.3–14.5 | Let the room into frame behind him, then isolate his face | Flash of light on the glasses. The cheer tails off. Give him a beat. |
| 14.5–15.5 | Across the street, a patrol car cuts under the sign | Blue and red against sunset. Pan the siren. Is he in trouble? |
| 15.5–17 | Wheel-stop height on the butterfly door | Footsteps into ignition. He thinks so. |
| 17–18.5 | Track the rear blades, light bar one lane over | Neon on paint. Wind and revs. How close will they get? |
| 18.5–21.5 | Reverse to a moving two-car portrait. “Can we get a picture too?” | Ease off the siren and repeat the same shutter at 20.9. They’re fans. |
| 21.5–24 | OC Ultra and the purchase lines | One dry bass hit. Leave on the laugh. |

Pilot • `fr-door`, frames 0–56. The goal is the game’s Friday night match in week 51. The officer’s line is trailer dialogue, written for the final cut. No voice-over.

## Version 3 (2026-12-27)

All takes redrawn on SwiftShader (`tools/trailer/v3-rolls.py T3 0 1 <takes>`), cut with `edit.py final --films T3 --edit-only`. The sound is unchanged.

- One night: the streets use the game's night, the bar and its lot say Friday 21:00. The entrance keeps its purple dusk.
- `fr-wing`: closer, two warm lamps copied for the shot; he walks up, turns to the seat, and the cut comes there.
- `fr-print` (new): the fan's picture of Chad, printed at frame 247 after two white frames. The police picture is printed at 627 and holds to the card. The first print takes nine frames from the crowd shot.
- `fr-goal`: the shades glint, heart eyes before the goal; the fans turn back and his pose drops after it.
- Captions all sit at the top; the first starts with Chad at 0.70 s. No blended frames.
- The walking takes are not repeatable: who is in the room depends on how long the page took to load. Look at a take before you use it.

## Version 3, repair (2026-12-27, evening)

- Torn hills behind Chad (film frames 21-56, 114-134, 465-509): the bar's camera sees from 5 cm to 2.6 km. Its near
  distance is 30 cm in those angles now, set by the takes, not in the game. Tried on one still first: that alone mends it.
- Dark patch in front of the car (465-509): the street map's parking surface (`near-roads`) lies 8 mm over the lot's
  own asphalt and hides the lamp light (`lot-pools`). The take lowers it 14 mm and lifts the lamp light 4 mm, which
  had shared the asphalt's height and flickered at the foot of the frame. The game itself still has both faults.
- The guard's angles in the cut are the earlier roll's frames (0-20, 57-113), copied into the new roll by hand.
