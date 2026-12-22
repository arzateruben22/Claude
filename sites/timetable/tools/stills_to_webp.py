"""Layover's stills into the site's pictures. python stills_to_webp.py <out folder> <img folder>"""
import os, sys
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
for name, file, size, q in (('front','still-front-2400',(2400,1080),80),('front-960','still-front-2400',(960,432),80),('counter','still-counter-1500',(1500,1800),78),('counter-750','still-counter-1500',(750,900),78),('card','still-card-1500',(1500,1000),76),('card-750','still-card-1500',(750,500),78),('wall','still-wall-2880',None,80)):
    im = Image.open(f'{src}/{file}.png').convert('RGB')
    if size and size != im.size: im = im.resize(size, Image.LANCZOS)
    im.save(f'{dst}/{name}.webp', quality=q, method=6); print(name, im.size, os.path.getsize(f'{dst}/{name}.webp')//1024, 'KB')
