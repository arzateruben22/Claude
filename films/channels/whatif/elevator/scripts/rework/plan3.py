"""v3 (3D rebuild) timeline facts for Python: chapters, the car's height, the voice lines and slots.
  python3 -I plan3.py <film_dir>     # writes timeline/voice_slots.json, timeline/film.json, out/chapters.txt, voice/README.md (PL part)
Mirrors scripts/rework/timeline.js (the JS side drives the picture).
"""
import json
import math
import re
import sys
from pathlib import Path

END = 558.0
CH = [("00", "Cold open: should he step out?", 0), ("01", "The ground floor (the equator)", 18), ("02", "Above the clouds (7 mi)", 74),
      ("03", "The deadly line (12 mi)", 126), ("04", "Space (62 mi)", 170), ("05", "The twist: why he falls", 222),
      ("06", "The space station (250 mi)", 320), ("07", "The long climb (spinning rope)", 370), ("08", "Arrival (22,236 mi)", 448),
      ("09", "He floats", 490), ("10", "Bonus: any higher?", 536)]
HEIGHT = [[0, 62], [13.4, 62], [17.6, 0], [44, 0], [58, 0.9], [66, 1.25], [72.5, 2.4], [76.5, 7], [119, 7], [130, 12], [163, 12], [176, 62],
          [321, 62], [330, 250], [372, 250], [450, 22236], [563, 22236]]

# the spoken lines (owner's voice, ElevenLabs): simple words, facts from claims.json / calc.out
LINES = [
    ("pl-00-hook", 1.5, "Mono took an elevator to space. Should he step out? Guess now."),
    ("pl-00-cliff", None, "Let's go back to the start."),
    ("pl-01-hook", 19.5, "The ride starts on a platform in the ocean, right on the equator."),
    ("pl-01-mid", 32.0, "The equator is the middle of the Earth, where it spins the fastest."),
    ("pl-01-cliff", None, "Next stop: above the clouds."),
    ("pl-02-hook", 75.5, "Seven miles up, the airplanes are below you."),
    ("pl-02-mid", 100.0, "Almost all the rain and storms happen down there."),
    ("pl-02-cliff", None, "A little higher, the air gets dangerous."),
    ("pl-03-hook", 127.5, "Twelve miles up, the air is so thin that water boils at body temperature."),
    ("pl-03-cliff", None, "Keep going. The sky is about to turn black."),
    ("pl-04-hook", 171.5, "Sixty-two miles up. This is where space begins."),
    ("pl-04-mid", 184.0, "The sky is black, even in the daytime, and you can see the Earth curve."),
    ("pl-04-cliff", None, "So can Mono just step out?"),
    ("pl-05-hook", 223.5, "First, a check: up here, Mono still weighs almost the same."),
    ("pl-05-mid1", 232.0, "So when he steps out... he falls!"),
    ("pl-05-mid2", 245.5, "Here's the secret. Throw a ball sideways, and it falls. Throw it faster, and it lands farther. "
                          "Throw it fast enough, and it falls all the way around the Earth. That's an orbit."),
    ("pl-05-mid3", 265.0, "To stay up here, you need to go sideways seventeen thousand five hundred miles an hour. The elevator only goes about a thousand."),
    ("pl-05-cliff", None, "To stay up, you don't need height. You need speed."),
    ("pl-06-hook", 321.5, "Here comes the space station. Same height... but it's going seventeen thousand five hundred miles an hour."),
    ("pl-06-cliff", None, "So how high does the elevator have to go?"),
    ("pl-07-hook", 371.5, "Spin a rope, and the far end swings around the fastest. The ribbon is like that rope."),
    ("pl-07-mid", 400.0, "The higher Mono climbs, the faster he swings around with the Earth."),
    ("pl-07-cliff", None, "Almost there."),
    ("pl-08-hook", 449.5, "Twenty-two thousand, two hundred thirty-six miles. Now his speed is exactly the speed he needs."),
    ("pl-08-cliff", None, "Now he can step out."),
    ("pl-09-hook", 491.5, "He floats! Earth still pulls on him. He's just moving fast enough to keep missing it."),
    ("pl-09-cliff", None, "Getting to space takes height. Staying there takes speed."),
    ("pl-10-bonus", 537.5, "And if he lets go any higher? He drifts away from Earth."),
]


def ch_end(code):
    i = [c for c, _, _ in CH].index(code)
    return CH[i + 1][2] if i + 1 < len(CH) else END


def voice_slots():
    out = []
    for code, st, text in LINES:
        words = len(text.replace("...", " ").split()); dur = round(words / 2.6 + 1.0, 2)
        if st is None:
            st = ch_end(code.split("-")[1]) - 1.0 - dur
        out.append(dict(code=code, text=text, start_s=round(st, 2), max_dur_s=dur, words=words))
    out.sort(key=lambda s: s["start_s"])
    for a, b in zip(out, out[1:]):
        assert a["start_s"] + a["max_dur_s"] <= b["start_s"] + 0.01, (a["code"], b["code"])
    return out


# the car's height (mi), monotone cubic in asinh space (same as film.js)
_U = lambda h: math.asinh(h / 0.3)
_UI = lambda u: 0.3 * math.sinh(u)
_X = [k[0] for k in HEIGHT]; _Y = [_U(k[1]) for k in HEIGHT]
_D = [(_Y[i + 1] - _Y[i]) / (_X[i + 1] - _X[i]) for i in range(len(_X) - 1)]
_M = [0.0] * len(_X)
for i in range(1, len(_X) - 1):
    if _D[i - 1] * _D[i] > 0:
        w1 = 2 * (_X[i + 1] - _X[i]) + (_X[i] - _X[i - 1]); w2 = (_X[i + 1] - _X[i]) + 2 * (_X[i] - _X[i - 1])
        _M[i] = (w1 + w2) / (w1 / _D[i - 1] + w2 / _D[i])


def car_mi(t):
    if t <= _X[0]:
        return _UI(_Y[0])
    if t >= _X[-1]:
        return _UI(_Y[-1])
    i = max(j for j in range(len(_X) - 1) if _X[j] <= t)
    h = _X[i + 1] - _X[i]; s = (t - _X[i]) / h; s2 = s * s; s3 = s2 * s
    return max(0.0, _UI((2 * s3 - 3 * s2 + 1) * _Y[i] + (s3 - 2 * s2 + s) * h * _M[i] + (-2 * s3 + 3 * s2) * _Y[i + 1] + (s3 - s2) * h * _M[i + 1]))


def main(film):
    slots = voice_slots()
    json.dump(slots, open(film / "timeline/voice_slots.json", "w"), indent=1, ensure_ascii=False)
    json.dump(dict(title="What If You Took an Elevator Into Space?", version="v3 (3D rebuild)", fps=30, size=[1920, 1080], duration_s=END,
                   aiArt=False, note="All picture is rendered 3D (three.js + a ray-marched Earth); the owner's ChatGPT plates are no longer used. Mono = the channel's 3D robot.",
                   chapters=[dict(code=c, title=n, start_s=s, end_s=ch_end(c)) for c, n, s in CH], voice=slots,
                   timeline_js="scripts/rework/timeline.js"), open(film / "timeline/film.json", "w"), indent=1, ensure_ascii=False)
    with open(film / "out/chapters.txt", "w") as f:
        for c, n, s in CH:
            f.write(f"{int(s // 60)}:{int(s % 60):02d} {n}\n")
    # the ElevenLabs sheet: replace the Possibility Lab section of voice/README.md
    rd = (film / "voice/README.md").read_text()
    a = rd.index("## Possibility Lab"); b = rd.index("## Upload")
    sec = ["## Possibility Lab: What If You Took an Elevator Into Space? (v3, 3D rebuild; curious, playful, a bit faster)",
           "Same voice and settings for every line. Copy the text exactly. Name each file with its code (e.g. `pl-05-mid2.mp3`).", ""]
    sec += [f"[{s['code']}]  \"{s['text']}\"" for s in slots]
    sec += ["Part lines: [pl-part-1] ... [pl-part-8]  \"Part one of eight. Full video on YouTube.\"",
            "Likes/follows (odd parts): [pl-like] \"If you like this, follow for the next part.\"  [oo-like] same text, One More Orbit voice.", "", ""]
    (film / "voice/README.md").write_text(rd[:a] + "\n".join(sec) + rd[b:])
    for s in slots:
        print(f"{s['code']:12s} {s['start_s']:7.2f} +{s['max_dur_s']:5.2f}  {s['text']}")
    print("words", sum(s["words"] for s in slots))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
