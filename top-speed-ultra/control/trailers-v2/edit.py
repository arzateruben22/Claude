#!/usr/bin/env python3
"""Resumable Ultra capture, colour, typography, mix, review copies and delivery.
Run from top-speed-ultra after npm run build. See README.md for the cut order.
"""
import argparse
import hashlib
import io
import json
import os
from functools import lru_cache
from pathlib import Path
import subprocess as sp
import sys
import wave

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from fontTools.ttLib import TTFont

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[1]
SCRATCH = ROOT / 'tests/out/trailers-v2'
RIG = ROOT / 'tools/trailer'
RESAMPLE = Image.Resampling.LANCZOS
FF = ['ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error', '-y']
FILENAMES = {'T1':'T1-after-dark', 'T1V':'T1-after-dark-vertical', 'T2':'T2-heat-5', 'T3':'T3-friday-night'}
LINES = [(21,57,'Do you know\nwho I am?'), (67,114,'Not sure.\nAsk at the bar.'),
         (135,177,'Wait. Is that Chad?'), (183,236,'Can I get a picture?'), (570,627,'Can we get\na picture too?')]

# The shutter's own frames (mix.py: 8.23 and 20.90 s): two white frames, then the picture as a print, held to the cut.
# at: (out, tilt, the part of the frame on the print, in its own pixels)
PHOTOS = {247: (264,-3.0,(60,300,1020,1500)), 627: (645,2.6,(48,290,1008,1490))}

# Friday's cleared frames, drawn but left out of the cut.
SPARE = {'fr-goal': (0,82)}
# (edit in, edit out, first usable source). The turntable holds the same
# frame until showDoors. 
TRIMS = {
    'night-wings': [(0,72,6)],
    'night-wings-v': [(0,72,6)],
}


def read_frame(folder, shot, f):
    def read(j):
        with Image.open(folder/f'f{j:04}.jpg') as source:
            return source.convert('RGB')
    for start,stop,first in TRIMS.get(shot,[]):
        if start <= f < stop:
            whole,part = divmod((f-start)*(stop-1-first),stop-1-start)
            im = read(first+whole)
            if part:
                im = Image.blend(im,read(first+whole+1),part/(stop-1-start))
            return im
    im = read(f)
    if shot=='fr-goal' and 116 <= f < 155:
        # A hat right under the lens cuts into the bottom edge: leave that strip out, for the whole angle.
        w,h = im.size
        im = im.resize((w,h),RESAMPLE,box=(w*.019,0,w*.981,h*.962))
    return im


def run(args):
    return sp.run(args, check=True, cwd=ROOT, stdout=sp.PIPE).stdout


@lru_cache(None)
def face(name):
    # Use the same licensed fonts and letterforms as the game, including its OC silhouette.
    font = TTFont(ROOT / 'ios-app/fonts' / (name + '-normal.woff2'))
    font.flavor = None
    stream = io.BytesIO()
    font.save(stream)
    return stream.getvalue()


@lru_cache(64)
def font(px, name='saira-semi-condensed-latin-700'):
    return ImageFont.truetype(io.BytesIO(face(name)), px)


def label(im, xy, words, px, ink='white', max_w=800, title=False, shadow=False):
    x,y = xy
    draw = ImageDraw.Draw(im)
    family = 'chakra-petch-latin-700' if title else 'saira-semi-condensed-latin-700'
    def bounds():
        return draw.multiline_textbbox((0,0), words, font=font(px,family), spacing=0, align='center')
    l,t,r,b = bounds()
    while r-l > max_w and px > 32:
        px -= 1
        l,t,r,b = bounds()
    if x-(r-l)/2 < 56 or x+(r-l)/2 > im.width-56 or y-(b-t)/2 < 80 or y+(b-t)/2 > im.height-80:
        raise ValueError('Unsafe title: '+words)
    pos = (round(x-(l+r)/2),round(y-(b+t)/2))
    kw = dict(font=font(px,family),spacing=0,align='center')
    if shadow:
        mask = Image.new('L',im.size)
        ImageDraw.Draw(mask).multiline_text((pos[0],pos[1]+4),words,255,stroke_width=10,**kw)
        im.paste((2,5,10),mask=mask.filter(ImageFilter.GaussianBlur(13)))
    draw.multiline_text(pos,words,ink,stroke_width=2 if shadow else 0,stroke_fill='#090c12',**kw)


@lru_cache(2)
def lockup(tall):
    mask = Image.open(ROOT / 'src/ui/assets/oc-mask.png').convert('RGBA').getchannel('A')
    mask = mask.resize((548,196) if tall else (732,262), RESAMPLE)
    draw = ImageDraw.Draw(mask)
    # Fit the actual glyph run before shearing it to match the OC rake.
    width = round(draw.textlength('ULTRA',font=font(148,'big-shoulders-display-latin-900')))+55
    ultra = Image.new('L',(width,230))
    ImageDraw.Draw(ultra).text((15,0),'ULTRA',255,font=font(148,'big-shoulders-display-latin-900'),anchor='lt')
    ultra = ultra.transform(ultra.size,Image.Transform.AFFINE,(1,0.155,-22,0,1,0),Image.Resampling.BICUBIC)
    ultra = ultra.crop(ultra.getbbox())
    uw = round(mask.width*0.46)
    ultra = ultra.resize((uw,round(ultra.height*uw/ultra.width)),RESAMPLE)
    alpha = Image.new('L',(mask.width+uw+12,mask.height))
    alpha.paste(mask)
    alpha.paste(ultra,(mask.width+12,round(mask.height*0.77)-ultra.height))
    return alpha


def card(size, i, length, film):
    w,h = size
    tall = h>w
    cx = 508 if tall else w//2
    cy = 748 if tall else 350
    phase = i/(length-1)
    y,x = np.ogrid[:120,:120]
    fall = np.exp(-((x-60)**2/1450+(y-46)**2/520))
    base = np.array([3,5,9])+fall[...,None]*np.array([9,13,21])
    im = Image.fromarray(base.astype('uint8')).resize(size,Image.Resampling.BILINEAR)
    alpha = lockup(tall)
    ay,ax = np.ogrid[:alpha.height,:alpha.width]
    ramp = [0,.23,.50,.53,.59,.88,1]
    colours = [(172,197,218),(255,255,255),(207,222,236),(130,151,176),
               (191,200,216),(253,223,189),(91,88,112)]
    glint = 24*np.exp(-((ax/alpha.width+ay/alpha.height*.08-phase*1.32+.12)/.10)**2)
    chrome = np.stack([np.interp(ay/alpha.height,ramp,c)+glint for c in zip(*colours)],axis=2)
    image = Image.fromarray(np.clip(chrome,0,255).astype('uint8'))
    image.putalpha(alpha)
    width = round(image.width*(.965+.035*(1-(1-phase)**3)))
    image = image.resize((width,round(image.height*width/image.width)),RESAMPLE)
    im.paste(image,(cx-image.width//2,cy-image.height//2),image)
    label(im,(cx,cy+(119 if tall else 153)),'T O P   S P E E D',32,'#cbd3db',title=True)
    label(im,(cx,cy+(303 if tall else 290)),'Coming soon on iPhone',68,'#f6f9ff',title=True)
    label(im,(cx,cy+(483 if tall else 455)),'Ultra graphics sold separately',42,'#dde2ed')
    item = 'Chad and the Rovente' if film=='T3' else 'Rovente'
    label(im,(cx,cy+(540 if tall else 510)),item+' sold separately',41,'#dde2ed')
    label(im,(cx,cy+(595 if tall else 565)),'in the Chad Pack (18+)',39,'#dde2ed')
    return im


@lru_cache(3)
def curve(film):
    # Hold the black point, open middle greys and roll the shoulders into the sky.
    blacks, mids, tops = {
        'T1': ((13,17,21),(116,120,125),(249,247,245)),
        'T2': ((12,16,20),(116,119,121),(251,245,237)),
        'T3': ((20,19,23),(136,132,128),(249,244,230)),
    }[film]
    return np.concatenate([np.interp(np.arange(256),[0,14,106,222,255],
        [3,blacks[k],mids[k],tops[k]-21,tops[k]]) for k in range(3)]).round().astype(int).tolist()


@lru_cache(4)
def lens(size, focus):
    y,x = np.ogrid[-1:1:128j,-1:1:128j]
    amount = np.clip((x*x + (y-focus)**2 - .42)*.48,0,.66)
    return Image.fromarray((255*amount).astype('uint8')).resize(size,Image.Resampling.BILINEAR)


@lru_cache(2)
def photo_print(shot, f, tilt, crop, data, size):
    # The still in a white border, a little turned, over itself out of focus and dark (after the December 23 film).
    w,h = size
    im = Image.frombytes('RGB',size,data)
    back = im.resize((w//8,h//8),Image.Resampling.BOX).filter(ImageFilter.GaussianBlur(6)).resize(size,Image.Resampling.BICUBIC)
    back = back.point([round(x*.30) for x in range(256)]*3)
    inner = im.crop(crop)
    paper = Image.new('RGBA',(inner.width+44,inner.height+150),(250,249,245,255))    # deeper below, like an instant print
    paper.paste(inner,(22,24))
    # Turn it with clear space round it, so the paper's edge stays smooth.
    room = Image.new('RGBA',(paper.width+8,paper.height+8),(250,249,245,0))
    room.paste(paper,(4,4))
    return room.rotate(tilt,Image.Resampling.BICUBIC,expand=True),back


def photograph(pic, i, shot, f):
    for at,(stop,tilt,crop) in PHOTOS.items():
        if not at <= i < stop:
            continue
        k = i-at
        if k < 2:
            return Image.blend(pic,Image.new('RGB',pic.size,'white'),(1,.86)[k])
        paper,back = photo_print(shot,f,tilt,crop,pic.tobytes(),pic.size)
        # It lands: a touch large, settles in four frames, then drifts in so the hold never looks stuck.
        zoom = (1.03,.99,.966,.96)[min(3,k-2)]+max(0,k-5)*.0009
        paper = paper.resize((round(paper.width*zoom),round(paper.height*zoom)),Image.Resampling.BICUBIC)
        spot = ((pic.width-paper.width)//2,(pic.height-paper.height)//2)
        shade = Image.new('L',pic.size)
        shade.paste(paper.getchannel('A').point([round(x*.7) for x in range(256)]),(spot[0],spot[1]+20))
        out = back.copy()
        out.paste((0,0,0),mask=shade.filter(ImageFilter.GaussianBlur(26)))
        out.paste(paper,spot,paper)
        if k == 2:
            out = Image.blend(out,Image.new('RGB',pic.size,'white'),.30)
        return out
    return pic


def print_frame(source, film, i, shot, f, title=True):
    # Small, bounded highlight halation. The centre stays at the source resolution.
    w,h = source.size
    pic = ImageEnhance.Color(source.point(curve(film))).enhance(1.035 if film!='T3' else 1.055)
    if shot.startswith('night-eye') and f < 26:
        # The running lights stay on even with the beams dipped. Open the
        # exposure with the beam cue, leaving some colour in the dark paint.
        t = max(0,(f-19)/7)
        gain = .58+.42*t*t*(3-2*t)
        pic = pic.point([round(x*gain) for x in range(256)]*3)
    if (shot=='v2-h2' and f<45) or (shot=='v2-h5' and f>=95):
        # The front faces away from the sunset. Open the shadow reds.
        pic = pic.point([round(x+0.28*x*(1-x/255)**2) for x in range(256)]+list(range(256))*2)
    if shot in ('fr-fans','fr-print','fr-wing','night-wings-v','night-valet-v'):
        # Keep the red doors legible against the dark sky and showroom
        # at phone size. The portrait camera sees more of both backgrounds.
        lift = {'fr-fans': .63 if f<42 else .23, 'fr-print': .23, 'fr-wing': .54,
                'night-wings-v': .65, 'night-valet-v': .20}[shot]
        pic = pic.point([round(x+lift*x*(1-x/255)**2) for x in range(256)]*3)
    if shot=='fr-photo':
        # Both cars' beams lie on the near road. Hold it down so the paint and the neon carry the picture.
        fall = Image.new('L',(1,h))
        fall.putdata([round(255*(1-.52*min(1,max(0,(y/h-.66)/.22)))) for y in range(h)])
        pic = ImageChops.multiply(pic,fall.resize(source.size).convert('RGB'))
    if shot=='fr-siren':
        # The bar is open: warm its windows. Nothing crosses them; the patrol car passes lower.
        glow = Image.new('L',(135,240))
        ImageDraw.Draw(glow).rectangle((0,113,71,135),fill=255)
        glow = glow.filter(ImageFilter.GaussianBlur(2.5)).resize(source.size,Image.Resampling.BICUBIC)
        warm = pic.point([min(255,round(x*g)) for g in (1.16,.95,.62) for x in range(256)])
        pic = Image.composite(warm,pic,glow)
        # Hold the neon back so the name reads through its own glow.
        sign = Image.new('L',(135,240))
        ImageDraw.Draw(sign).rectangle((37,97,88,108),fill=255)
        sign = sign.filter(ImageFilter.GaussianBlur(3.4)).resize(source.size,Image.Resampling.BICUBIC)
        pic = Image.composite(pic.point([round(255*(x/255)**2.4) for x in range(256)]*3),pic,sign)
    bloom = pic.resize((w//8,h//8), Image.Resampling.BOX).point(
        [max(0,round((x-154)*.17)) for x in range(256)]*3)
    pic = ImageChops.screen(pic,bloom.filter(ImageFilter.GaussianBlur(2.3)).resize(pic.size,Image.Resampling.BILINEAR))
    focus = lens(source.size,-.1 if film=='T3' else .08)
    detail = shot.startswith(('fr-door','fr-fans','night-eye','night-blade'))
    fast = shot.startswith(('night-dive','night-exit','v2-h'))
    if fast:
        # Short radial exposure on the far margins only. Avoid double images at cuts.
        edge = pic.resize((w+6,h+6),Image.Resampling.BILINEAR).crop((3,3,w+3,h+3))
        edge = Image.blend(pic,edge,.37)
    elif detail:
        edge = pic.filter(ImageFilter.GaussianBlur(2))
    else:
        edge = pic
    pic = Image.composite(edge.point([round(x*.88) for x in range(256)]*3),pic,focus)
    # One fine monochrome emulsion shared by all three channels. Film-frame
    # coordinates carry it through the loop point of H1.
    grain = np.random.default_rng(f+1729).normal(127.5,1.28,(h,w)).round().astype('uint8')
    pic = ImageChops.add(pic,Image.fromarray(grain).convert('RGB'),offset=-128)
    if film=='T3':
        pic = photograph(pic,i,shot,f)
    if title and film=='T3':
        for a,b,line in LINES:
            if a <= i < b:
                label(pic,(504,405),line,77,shadow=True)
    if title and film=='T2':
        for heat,start in enumerate([0,75,180,270,375],1):
            if start<=i<start+28:
                # B and C preview later action before the chase starts.
                if heat==1 and shot!='v2-h1':
                    break
                label(pic,(272,336),'HEAT  '+str(heat),84,'#fff6eb',max_w=364,title=True,shadow=True)
    return pic


def fingerprint(files, key):
    digest = hashlib.sha256(key.encode())
    for path in files:
        digest.update(path.read_bytes())
    return digest.hexdigest()[:16]


def expose(job, shots, build, reshoot, skip_capture):
    # Rolls belong to a particular build and camera unit. An interrupted pass
    # can resume without mixing different builds in one edit.
    for name in dict.fromkeys(shot for shot,_ in job if shot in shots):
        take = shots[name]
        folder = SCRATCH / 'sources' / name
        signature = fingerprint([build / 'top-speed-ultra.html'] +
                                [RIG / (p+'.mjs') for p in ('capture','rig','shots','walk','drift')], take['key'])
        used = sorted({i for key,i in job if key==name})
        # Pilots and A/B/C hooks can come back from a single short range. Full
        # editorial takes always start from frame zero in one uninterrupted run.
        first,last = used[0],used[-1]
        if name in SPARE or name in ('fr-fans','fr-print','fr-photo'):
            first,last,used = 0,take['frames']-1,list(range(take['frames']))    # the cut skips or holds; the roll is whole
        if used != list(range(first,last+1)):
            raise ValueError('Camera range has holes: '+name)
        partial = len(used)!=take['frames']
        if partial and (folder/signature/'checked').exists() and name not in reshoot:
            yield name,folder/signature/name
            continue
        dest = folder / (signature+(f'-{first}-{last}' if partial else ''))
        stamp = dest / 'checked'
        if name in reshoot and stamp.exists():
            stamp.unlink()
        if not stamp.exists():
            log = f'capture-{first}.json' if last<take['frames']-1 else 'capture.json'
            if skip_capture:
                # Recheck a completed roll after trimming the discarded heads.
                if name not in TRIMS or not (dest/name/log).exists() or name in reshoot:
                    raise ValueError('Missing camera roll for this build: '+name)
            else:
                dest.mkdir(parents=True,exist_ok=True)
                print('Camera',name,signature,flush=True)
                env = os.environ.copy()
                if take['walk'] and env.get('TRAILER_WALK_ANGLE'):
                    env['TRAILER_ANGLE'] = env['TRAILER_WALK_ANGLE']
                sp.run(['node',RIG/'capture.mjs','--unit='+take['unit'],'--build='+str(build),
                        '--shot='+name,'--out='+str(dest)]+([f'--range={first}-{last}'] if partial else []),
                       cwd=ROOT,check=True,env=env)
            trace = json.loads((dest/name/log).read_text())
            if trace['shot']!=name or trace['frames']!=len(used) or trace['size']!=take['size'] or trace['errors']:
                raise ValueError('Incomplete or damaged capture: '+name)
            if take['walk'] and (trace['onfoot']['quality']!='ultra' or trace['walk']['frames']!=last+1):
                raise ValueError('Wrong preset or incomplete walk: '+name)
            if (trace.get('log') or {}).get('collisions') or any(row.get('over') for row in trace.get('trace',[])):
                raise ValueError('Collision or end of run: '+name)
            if name.startswith('v2-h') and len(trace.get('trace',[]))!=last+1:
                raise ValueError('Missing Pursuit telemetry: '+name)
            if name.startswith('night-wings') and trace.get('open')!=1:
                raise ValueError('Garage shot ended before both doors opened')
            last = None
            for j in used:
                if j in SPARE.get(name,()) or any(a<=j<first for a,_,first in TRIMS.get(name,[])):
                    continue
                path = dest/name/f'f{j:04}.jpg'
                with Image.open(path) as pic:
                    if pic.size!=tuple(map(int,take['size'].split('x'))):
                        raise ValueError('Unexpected canvas: '+str(path))
                    key = hashlib.sha256(pic.tobytes()).digest()
                    if key==last or pic.convert('L').getextrema()[1]<26 or pic.getbbox() is None or all(
                            low==high for low,high in pic.getextrema()):
                        raise ValueError('Repeated or blank frame: '+str(path))
                    last = key
            stamp.write_text(signature)
        yield name,dest/name


def meter(path, frames, size):
    meta = json.loads(run(['ffprobe','-v','error','-show_streams','-of','json',path]))['streams']
    v = next(s for s in meta if s['codec_type']=='video')
    a = next(s for s in meta if s['codec_type']=='audio')
    if (v['codec_name'],a['codec_name'],v['width'],v['height'],v['avg_frame_rate'],int(v['nb_frames'])) != (
            'h264','aac',*size,'30/1',frames) or abs(float(a['duration'])-frames/30)>.034:
        raise ValueError('Wrong video format, frame count or audio duration')
    result = sp.run(['ffmpeg','-nostdin','-nostats','-hide_banner','-i',path,'-vn','-af',
                     'loudnorm=I=-14:TP=-1:LRA=20:print_format=json','-f','null','-'],
                    capture_output=True,text=True,check=True).stderr
    data = json.loads(result[result.rindex('{'):result.rindex('}')+1])
    lu,peak = float(data['input_i']),float(data['input_tp'])
    print(f'{path.name} • {frames} frames • {size} • {lu:+.2f} LUFS • {peak:+.2f} dBTP • {path.stat().st_size:,} bytes')
    if not (-14.7 <= lu <= -13.3 and peak <= -1) or path.stat().st_size>=50_000_000:
        raise ValueError('Outside delivery limits: '+path.name)


def print_roll(edl, id, timeline, dest, kind, args):
    cut = edl['cuts'][id]
    film = id[:2]
    full = kind in ('rough','final')
    wide = id=='T1'
    size = tuple(map(int,cut['size'].split('x')))
    target = ((960,540) if wide else (540,960)) if kind=='rough' else size
    path = dest.with_suffix('.mp4')
    draft = dest.with_suffix('.working.mp4')
    target_w,target_h = target
    # Check the type and both legal lines before starting a long recording.
    card(size,0,75,film)
    sound = SCRATCH / (dest.name+'.wav')
    sp.run([sys.executable,OUT/'mix.py',film,sound]+([] if full else ['--clip','0',str(len(timeline)/30)]),check=True)
    with wave.open(str(sound),'rb') as wav:
        if wav.getframerate()!=48000 or wav.getnframes()!=1600*len(timeline) or wav.getnchannels()!=2:
            raise ValueError('PCM does not end on picture')
    sources = dict(expose(timeline,edl['shots'],args.build,args.reshoot,args.edit_only))
    card_length = sum(shot=='card' for shot,_ in timeline)
    thumb_w,thumb_h,cols = (400,225,4) if wide else (216,384,8)
    sample = list(range(0,len(timeline),15))
    sheet = Image.new('RGB',(cols*thumb_w,((len(sample)+cols-1)//cols)*(thumb_h+28)),(7,10,16))
    cmd = FF+['-f','rawvideo','-pix_fmt','rgb24','-s:v',f'{target_w}x{target_h}','-r','30','-i','pipe:0',
              '-i',sound,'-map','0:v:0','-map','1:a:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
              '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:v','libx264','-preset',
              'fast' if kind=='rough' else 'slow','-crf','18','-maxrate','9700k','-bufsize','13000k','-g','60',
              '-c:a','aac','-b:a','320k' if film=='T2' else '256k','-movflags','+faststart',draft]
    with sp.Popen(cmd,stdin=sp.PIPE) as enc:
        try:
            for i,(shot,f) in enumerate(timeline):
                if shot=='black':
                    im = Image.new('RGB',size,(1,2,4))
                elif shot=='card':
                    im = card(size,f,card_length,film)
                else:
                    rgb = read_frame(sources[shot],shot,f)
                    im = print_frame(rgb,film,i,shot,f)
                    if full and i==cut['covers']:
                        cover = print_frame(rgb,film,i,shot,f,False)
                        cover.save(dest.with_suffix('.thumb.jpg'),quality=93,subsampling=0)
                if full and i%15==0:
                    x,y = (i//15%cols)*thumb_w,(i//15//cols)*(thumb_h+28)
                    sheet.paste(im.resize((thumb_w,thumb_h),RESAMPLE),(x,y))
                    ImageDraw.Draw(sheet).text((x+8,y+thumb_h+2),f'{i/30:04.1f} s   {shot}',font=font(16),fill='#bfd1e1')
                enc.stdin.write((im if size==target else im.resize(target,RESAMPLE)).tobytes())
        finally:
            enc.stdin.close()
    if enc.returncode:
        raise RuntimeError('Encoder stopped')
    meter(draft,len(timeline),target)
    draft.replace(path)
    if full:
        sheet.save(dest.with_suffix('.sheet.jpg'),quality=84,subsampling=0)
    sound.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage',choices=['pilots','rough','final','openings'])
    parser.add_argument('--build',type=Path,default=ROOT/'dist')
    parser.add_argument('--films',nargs='+',choices=list(FILENAMES),default=list(FILENAMES))
    parser.add_argument('--reshoot',nargs='+',default=[])
    parser.add_argument('--edit-only',action='store_true')
    args = parser.parse_args()
    args.build = args.build.resolve()
    edl = json.loads(run(['node',RIG/'v2-edl.mjs','--json']))
    if set(args.reshoot)-set(edl['shots']):
        parser.error('Unknown take to reshoot')
    SCRATCH.mkdir(parents=True,exist_ok=True)
    directory = SCRATCH/'rough' if args.stage=='rough' else OUT
    if args.stage in ('pilots','openings'):
        directory /= args.stage
    directory.mkdir(exist_ok=True)
    if args.stage=='openings':
        for key,timeline in edl['hooks'].items():
            print_roll(edl,'T2',timeline,directory/('Heat-5-'+key),'openings',args)
            args.reshoot = []
        return
    for film in args.films:
        if args.stage=='pilots':
            if film not in edl['pilots']:
                continue
            timeline = edl['pilots'][film]
        else:
            timeline = edl['cuts'][film]['list']
        print_roll(edl,film,timeline,directory/FILENAMES[film],args.stage,args)


if __name__=='__main__':
    main()
