"""Assemble original 390 x 844 frame pairs. Run in the game root after wide-streets-views.mjs."""
from pathlib import Path
from sys import argv
from PIL import Image, ImageDraw, ImageFont

dest = Path(__file__).parent
src = Path('tests/out')
pilot = '--pilot' in argv
names = {'dupont':'South Dupont Drive', 'orangewood':'East Orangewood Avenue',
         'college':'South State College Boulevard', 'claudina':'South Claudina Way',
         'katella':'East Katella Avenue', 'anaheim':'Anaheim Boulevard'}
font = ImageFont.truetype('DejaVuSans-Bold.ttf', 17)
detail = ImageFont.truetype('DejaVuSans.ttf', 15)
for name, title in names.items():
    if pilot and name!='dupont':
        continue
    for tier, time in [('low','day')] if pilot else [(q,t) for q in ('low','ultra') for t in ('day','night')]:
        if "--low" in argv and tier!="low": continue
        if "--day" in argv and time!="day": continue
        image = Image.new('RGB', (810,1824), '#0a101e')
        d = ImageDraw.Draw(image)
        caption = 'Retro Low' if tier=='low' else 'Ultra graphics sold separately'
        d.text((10,10), title, font=font, fill='white')
        d.text((800,11), time.title()+'   /   '+caption, anchor='ra', font=detail, fill='#83e5ed')
        for i,cam in enumerate(['cockpit','above' if pilot else 'chase']):
            for j,build in enumerate(['before','after']):
                path = src / (('pilot-' if pilot else '') + build) / f'{name}-{tier}-{time}-{cam}.jpg'
                with Image.open(path) as frame:
                    assert frame.size==(390,844)
                    x,y=10+400*j, 77+885*i
                    d.text((x,y-26), build.title()+'   /   '+cam.title(), fill='#ccdef4', font=detail)
                    image.paste(frame, (x,y))
        image.save(dest/('dupont-pilot.jpg' if pilot else f'{name}-{tier}-{time}.jpg'),quality=80,optimize=True)
