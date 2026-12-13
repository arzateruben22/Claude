"""Measure neighbourhood changes across four centimetres. No screenshot editing."""
from pathlib import Path
from PIL import Image
from statistics import mean

def jump(a,b):
    with Image.open(a) as x, Image.open(b) as y:
        assert x.size==y.size
        pairs=zip(x.convert("RGB").get_flattened_data(),y.convert("RGB").get_flattened_data())
        return 100*mean(sum(abs(v-w) for v,w in zip(p,q))>=72 for p,q in pairs)
out=Path('tests/out/finish')
for ramp,time in ((124,'day'),(124,'night'),(209,'day'),(149,'day')):
    name=f'low-{ramp}-{time}'
    for root,label in [(out,'control'),(out,'continuity')]:
        frames=[root/f'{label}-{name}-{step}.png' for step in ('-0.02','0.02')]
        if all(p.exists() for p in frames): print(name,label,round(jump(*frames),2))
for tag in ('control','continuity'):
    frames=[out/f'{tag}-low-472-{s}-day.png' for s in ('69.98','70.02')]
    if all(p.exists() for p in frames): print('472 return',tag,round(jump(*frames),2))

# Same 79 by 16 pixel strip inside the right shoulder on every day frame.
for ramp in (124,209,149):
    for tag in ('control','continuity'):
        rgb=[]
        for step in ('-0.02','0.02'):
            with Image.open(out/f'{tag}-low-{ramp}-day-{step}.png') as frame:
                pixels=[frame.getpixel((x,y))[:3] for x in range(423,502) for y in range(268,284)]
                rgb.append([mean(channel) for channel in zip(*pixels)])
        print('shoulder',ramp,tag,round(mean(abs(a-b) for a,b in zip(*rgb)),2))

for ramp,time in ((124,'day'),(124,'night'),(209,'day'),(149,'day')):
    frames=[out/f'continuity-low-{ramp}-{time}-{s}.png' for s in ('8.98','9.02')]
    if all(p.exists() for p in frames): print('release',ramp,time,round(jump(*frames),2))
