"""Reality Rulebook S3 Part 3, v2 (the 18 Nov attention formula): cold open on the burst, fewer words, a Guess chip and its answer.
Times below are PICTURE time (pt); the film starts with a COLD-second cold open, so film time = COLD + pt.
Line windows are placeholders (about 0.36 s a word); the owner's recording retimes them. Part 3 is odd: spoken like/follow (D3/D4), no closer."""
FPS = 30
W, H = 1080, 1920
COLD = 2.8
TOTAL = 52.8          # picture time at the end

LINES = [  # (id, text, start, end) in picture time; L1 is the cold open (film time 0.3-2.7)
    ("L1", "Three hundred fifty-five degrees. Bang.", None, None),
    ("L2", "Let's slow it down… a hundred times.", 0.6, 3.5),
    ("L3", "Inside, a tiny drop of water turned to steam.", 5.0, 8.3),
    ("L4", "That white foam is starch, puffed up by the steam.", 12.0, 15.9),
    ("L5", "Now a soap bubble.", 19.4, 21.0),
    ("L6", "A hundred times slower isn't enough. Let's go a thousand.", 21.8, 25.8),
    ("L7", "A popped kernel touches it, and the hole races around the bubble. The film rolls up into a ring of tiny droplets.", 26.0, 33.5),
    ("L8", "In real life, this whole pop is over in about a hundredth of a second.", 34.0, 39.0),
    ("D3", None, 39.5, 41.56),
    ("L9", "The skin? About a hundred times thinner than a human hair.", 42.1, 47.1),
    ("L10", "Next time, we slow down something you can't even see: sound.", 47.6, 51.8),
]

COLD_CAPTION = ("355 degrees. Bang.", 0.3, 2.7)       # film time
CAPS = [
    ("Let's slow it down…\na hundred times.", 0.6, 3.5),
    ("Inside, a tiny drop of water\nturned to steam.", 5.0, 8.3),
    ("That white foam is starch,\npuffed up by the steam.", 12.0, 15.9),
    ("Now a soap bubble.", 19.4, 21.4),
    ("A hundred times slower\nisn't enough. Let's go a thousand.", 21.8, 25.8),
    ("A popped kernel touches it.\nThe hole races around the bubble.", 26.0, 29.8),
    ("The film rolls up into\na ring of tiny droplets.", 29.9, 33.5),
    ("In real life, this whole pop is over\nin about a hundredth of a second.", 34.0, 39.0),
    ("The skin? About a hundred times\nthinner than a human hair.", 42.1, 47.1),
    ("Next time, we slow down something\nyou can't even see: sound.", 47.6, 51.8),
]
# on-screen chips (they add information and never repeat a caption): (label, text, start, end)
CHIPS = [("GUESS", "How thin is its skin?", 19.6, 27.6),
         ("ANSWER", "Under 0.00004 in", 42.4, 48.4)]

COUNTER = [
    ("1×", "real time", "one popcorn kernel", 0.0, 2.9),
    ("100×", "slower", "one popcorn kernel", 2.9, 19.9),
    ("100×", "slower", "one soap bubble", 19.9, 24.6),
    ("1,000×", "slower", "one soap bubble", 24.6, 48.8),
    ("1,000×", "up next", "sound", 48.8, TOTAL),
]
CARD = (29.6, 34.0)
T_BURST = 4.5
T_POP = 28.4
