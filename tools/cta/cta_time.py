"""Print the time (s) the like/follow pop-up should start: 0.25 s before the spoken word "like" in the film's
captions (both caption formats: line groups with [word, t] pairs, and Skin Sense's per-word list).
    python3 -I cta_time.py film.json      -> e.g. 50.24   (exit 1 if no "like" in the captions)
"""
import json, re, sys

f = json.load(open(sys.argv[1]))
caps = f.get("captions") or f.get("caps") or []
words = []
for c in caps:
    if isinstance(c, dict) and "w" in c:                       # Skin Sense: one entry per word
        words.append((c["w"], c["t0"]))
    elif isinstance(c, dict) and c.get("text") and not c.get("lines"):   # One More Orbit: one line, no word times
        ws = str(c["text"]).split()
        span = max(0.1, float(c.get("t1", c["t0"] + 1)) - float(c["t0"]))
        for j, w in enumerate(ws):                                         # spread the words evenly over the line
            words.append((w, float(c["t0"]) + span * j / max(1, len(ws))))
    elif isinstance(c, dict) and c.get("lines"):
        for ln in c["lines"]:
            for w in ln:
                if isinstance(w, list) and len(w) >= 2:
                    words.append((str(w[0]), float(w[1])))
for i, (w, t) in enumerate(words):
    if re.sub(r"[^a-z]", "", w.lower()) == "like":
        nxt = " ".join(x[0].lower() for x in words[i:i + 4])
        if any(k in nxt for k in ("follow", "subscribe", "and")):
            print(round(max(0.0, t - 0.25), 3))
            sys.exit(0)
sys.exit(1)
