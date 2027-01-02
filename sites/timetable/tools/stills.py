"""The still pictures of the room: stage-dark (the first frame), stage-lit (without JavaScript or WebGL, and the sign-in page)
and one per barber for the visit page. python3 stills.py room, or S=2 python3 stills.py visits (two minutes)."""
import os, sys
import numpy as np
from PIL import Image
import relight as R
IMG = R.HERE + '../img/'
def save(name, picture, quality):
    Image.fromarray((np.clip(picture, 0, 1) * 255).astype(np.uint8)).save(IMG + name + '.webp', quality=quality, method=6)
if sys.argv[1] == 'room':
    for name, on, quality in (('stage-dark', [0, 0, 0, 0], 60), ('stage-lit', [1, 1, 1, 1], 74)):
        save(name, R.finish(R.scene(on, day=.16, amb=.034)), quality)
if sys.argv[1] == 'visits':
    for i, (name, x) in enumerate((('manny', 235), ('dre', 707), ('marisol', 1181), ('jun', 1662))):
        on = [0, 0, 0, 0]; on[i] = 1
        room = R.finish(R.scene(on, day=.16, amb=.034))
        save('visit-' + name, room[0:600 * R.S, (x - 210) * R.S:(x + 210) * R.S], 72)
