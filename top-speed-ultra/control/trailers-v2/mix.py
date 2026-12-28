#!/usr/bin/env python3
"""Render an original score and sound edit. See SOUNDS.md for sources.

python mix.py T1 mix.wav
python mix.py T2 opening.wav --clip 0 1
python mix.py T3 - | ffmpeg -i - ...
"""
import argparse
import io
import json
from pathlib import Path
import subprocess
import sys
import wave

import numpy as np
from scipy import ndimage, signal

SR = 48_000
LIB = Path(__file__).resolve().parent.parent / 'trailers-three-2026-12-23'
TAU = 2 * np.pi


def n(seconds):
    return round(seconds * SR)


def clock(seconds):
    return np.arange(n(seconds)) / SR


def amp(db):
    return 10 ** (db / 20)


def hz(key):
    return 440 * 2 ** ((key - 69) / 12)


def tone(frequency, t):
    return np.sin(TAU * t * frequency)


def phase(freq):
    return (TAU / SR) * np.cumsum(freq)


def band(x, low, high):
    return signal.sosfilt(signal.butter(2, [low, high], btype='band', fs=SR, output='sos'), x, axis=0)


def edge(t, attack=.005, release=.012):
    # Half-cosine at each edit. Even a hard cut shouldn't produce a sample click.
    return np.sin(np.pi*.5*np.minimum(t/attack, (t[-1]-t)/release).clip(0, 1))**2


def ref(x):
    """Busiest 40 ms. A bell's decay length doesn't set its perceived strike level."""
    k = min(n(.04), len(x))
    a = x[:len(x)//k*k].reshape(len(x)//k, -1)
    return x / max(1.e-9, np.sqrt(np.max(np.mean(a*a, axis=1))))


def stereo(x, pan):
    theta = np.asarray(pan) * np.pi/4 + np.pi/4
    return x.reshape(len(x), -1) * np.stack([np.cos(theta), np.sin(theta)], -1)


def read(name):
    path = next(LIB.glob('*/sounds/' + name + '.mp3'))
    data = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(path),
                                    '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'])
    return np.frombuffer(data, '<f4').reshape(-1, 2).astype(float)


class Session:
    def __init__(self, duration, seed, loop=False):
        self.rng = np.random.default_rng(seed)
        self.duration = duration
        self.loop = loop
        self.dry = np.zeros((n(duration), 2))
        self.room = np.zeros(n(duration))
        self.silence = None

    def lay(self, at, x, db, pan=0, send=.12):
        """Place at subframe accuracy. Heat 5 wraps moving sound across frame zero."""
        x = amp(db) * ref(stereo(x, pan))
        i = n(at)
        length = len(self.dry)
        if self.loop:
            i %= length
        start, end = max(i, 0), min(i + len(x), length)
        if start >= end:
            return
        def add(start, a):
            self.dry[start:start+len(a)] += a
            if send:
                self.room[start:start+len(a)] += send * a.mean(1)
        add(start, x[start-i:end-i])
        if self.loop and i + len(x) > length:
            add(0, x[length-i:])

    def air(self, t, lo=60, hi=1500):
        return ref(band(self.rng.standard_normal(len(t)), lo, hi))

    def field(self, at, seconds, db, name, offset=0, pan=0, attack=.05, release=.15):
        x = read(name)[n(offset):n(offset)+n(seconds)]
        t = np.arange(len(x))/SR
        self.lay(at, x * edge(t, attack, release)[:, None], db, pan, .03)

    def drive(self, at, rpm, db, pan=0, load=1):
        """One phase per crank. Two uneven banks, exhaust reflections and intake turbulence.
        The pitch drop, breath and short snap travel together over each shift.
        """
        t = clock(rpm[-1][0])
        speed = np.interp(t, *zip(*rpm)) / 60
        speed *= 1 + .006*self.air(t, 3, 27) + .003*tone(8.4, t)
        p = phase(speed)
        open_gas = np.clip(1 + np.gradient(speed)*SR*.013, .13, 1) * load
        # Sub bass is phase coherent. Higher orders ring differently in the two pipes.
        motor = .83*np.sin(p) + .48*np.sin(2*p + .25) + .29*np.sin(1.5*p - .8)
        bark = np.sin(4*p + .35*np.sin(1.5*p)) + .57*np.sin(8*p + .12*np.sin(2*p))
        bark += .19*np.sin(12*p + .9) + .22*np.sin(6.5*p - .85) + .14*np.sin(16*p - .35)
        bark = np.tanh(bark * (1.3 + open_gas)) * (.73 + .15*np.sin(.5*p))
        exhaust = band(bark, 72, 2900) + .35*band(bark, 670, 910)
        intake = self.air(t, 300, 2900) * (.36 + .13*np.sin(4*p)) + .1*np.sin(p*11.03)
        low = np.tanh(1.1*motor + .35*bark)
        out = low*.75 + (.23 + .55*open_gas)*exhaust + open_gas*.57*intake
        out *= (.49 + .51*open_gas) * edge(t, .048, .095)
        pos = np.linspace(*pan, len(t)) if isinstance(pan, tuple) else pan
        self.lay(at, out, db, pos, .13)

    def passby(self, at, db, direction=1, speed=40, clearance=2.4, wet=False):
        """Doppler from the radial component of velocity. Spray lags behind the body."""
        t = clock(1.7) - .65
        y = t * speed
        dist = np.hypot(clearance, y)
        near = clearance / dist
        p = phase(92 * 343 / (343 + speed*y/dist))
        car = np.sin(p*4) + np.sin(p*1.5) + .55*np.sin(p*8+.3)
        air = self.air(t, 50, 330) + .68*self.air(t, 300, 2100)
        road = self.air(t, 1600, 8000) * (.15 + .42*near)
        x = near**.72 * (.68*np.tanh(car) + air*near**.68 + road)
        if wet:
            x += self.air(t, 3300, 12500) * .7*np.exp(-np.abs(t-.04)/.21)
        self.lay(at-.65, x * edge(t+.65, .27, .5), db, direction*.89*y/dist, .17)

    def asphalt(self, at, seconds, db, wet=False):
        t = clock(seconds)
        wind = .75 + .14*tone(.81, t) + .12*tone(1.23, t)
        beds = []
        for ch in range(2):
            x = self.air(t, 110, 690) * wind + self.air(t, 660, 1700) * .4
            x += self.air(t, 2100, 6800)*(.58 if wet else .1) * (1 + .21*tone(10.9 + ch*.2, t))
            beds.append(x * edge(t, .19, .29))
        self.lay(at, np.stack(beds, 1), db, send=0)

    def siren(self, at, seconds, db, direction, rate=1):
        t = clock(seconds)
        y = t / seconds
        pitch = 745 + 310*np.sin((t*rate-.27)*3.8) + 40*tone(1.36, t)
        p = phase(pitch * (1.07 - .17*y))
        horn = np.sin(p) + .37*np.sin(2.004*p) + .15*np.sin(3*p)
        self.lay(at, horn * edge(t, .19, .32), db, direction*.7*(2*y-1), .45)

    def smash(self, at, db, key=28, span=1.45):
        t = clock(span)
        low = phase(hz(key)*(1+.9*np.exp(-t/.075)+2.8*np.exp(-t/.009)))
        boom = np.tanh(1.6*np.sin(low) + .67*np.sin(low*2.01))
        x = boom * np.exp(-t/(span*.31)) + self.air(t, 90, 1000)*np.exp(-t/.094)
        x += .36*self.air(t, 1300, 7700)*np.exp(-t/.024)
        self.lay(at, x * edge(t, .0008, span*.21), db, 0, .26)

    def sweep(self, at, seconds, db, direction=1, inhale=True):
        t = clock(seconds)
        y = t / seconds
        a = y if inhale else (1-y)
        body = self.air(t, 110, 700) * (1-a) + .8*self.air(t, 500, 2500)
        hiss = .64*self.air(t, 2200, 9200) * a
        wash = (body + hiss) * a**2.2
        self.lay(at, wash*edge(t, .012, .012), db, direction * (y-.5), .22)

    def click(self, at, db, pan=0, f=1600, decay=.012):
        t = clock(decay*6)
        ping = .4*tone(f*.32, t) + .24*tone(f*.96, t) + self.air(t, f*.5, min(f*3,18200))
        self.lay(at, ping * np.exp(-t/decay) * edge(t, .0003, .005), db, pan, .09)

    def shutter(self, at, db, pan):
        for offset, pitch, decay, gain in [(0,3500,.006,0),(.012,780,.017,-2),(.059,2300,.013,-3)]:
            self.click(at+offset, db+gain, pan, pitch, decay)

    def note(self, at, key, span, db, instrument, pan=0):
        t = clock(span)
        p = TAU * t * hz(key)
        if instrument == 'keys':
            # Tines over a rounded hammer.
            x = np.sin(p + 1.8*np.sin(p*2.003)*np.exp(-t/.12))
            x += .36*np.sin(2.005*p) + .07*np.sin(6.86*p)*np.exp(-t/.36)
            x *= edge(t, .003, span*.29) * np.exp(-t/(.48*span))
            room = .33
        elif instrument == 'bell':
            x = sum(g*np.sin(p*k)*np.exp(-t/d) for g,k,d in
                    [(1,1,.61),(.42,2.007,.8),(.24,3.117,.17),(.27,4.317,.125),(.19,5.81,.09)])
            x *= edge(t, .001, span*.27)
            room = .56
        elif instrument == 'bass':
            p += .56 * (1 - np.exp(-t/.021))
            x = np.sin(p) + .64*np.sin(2*p) + .46*np.sin(3*p)*np.exp(-t/.21)
            x += .27*self.air(t, 360, 1500)*np.exp(-t/.03)
            x = np.tanh(x*1.35)*edge(t, .002, .04)*np.exp(-t/(span*.63))
            room = .045
        elif instrument == 'pulse':
            x = sum(np.sin(k*p + .46*np.sin(p*.5))*np.exp(-k*t/.25)/k**.48 for k in range(1,10))
            x *= edge(t, .002, span*.29)
            room = .18
        elif instrument == 'brass':
            p += .95*(np.exp(-t/.03)-1) + .23*tone(5.4,t)
            x = np.tanh(np.sin(p) + .53*np.sin(p*2.01) + .31*np.sin(p*3.001))
            x += .21*np.sin(p*4)*np.exp(-t/.4) + .055*self.air(t, 480, 2500)
            x *= edge(t, min(span*.23, .068), span*.43)
            room = .32
        elif instrument == 'bow':
            x = 0
            for ratio in (1.0031, .9967, 1):
                vib = .38*tone(self.rng.uniform(4.2,5.3), t)
                q = p * ratio + vib + self.rng.uniform(-3,3)
                x += np.sin(q)+.37*np.sin(2*q)+.22*np.sin(3*q)+.13*np.sin(4*q)
            x += .16*self.air(t, 760, 4100)
            x *= (.76+.24*t/span)*edge(t, min(.64, .28*span), span*.24)
            room = .6
        else:
            raise ValueError(instrument)
        self.lay(at, x, db, pan, room)

    def chord(self, at, keys, span, db, instrument, spread=.58, strum=.008):
        for i, (key, pan) in enumerate(zip(keys, np.linspace(-spread, spread, len(keys)))):
            self.note(at + i*strum, key, span, db - 10*np.log10(len(keys)), instrument, pan)

    def drum(self, at, db, kind, pan=0):
        if kind == 'kick':
            t = clock(.39)
            p = phase(49 + 82*np.exp(-t/.045) + 130*np.exp(-t/.005))
            x = np.tanh(1.6*np.sin(p)+.54*np.sin(2*p)) * np.exp(-t/.11)
            x += self.air(t, 1400, 4600)*.55*np.exp(-t/.005)
        elif kind == 'snare':
            t = clock(.29)
            x = np.sin(phase(182+77*np.exp(-t/.03)))*np.exp(-t/.064)
            x += .94*self.air(t, 870, 7800)*np.exp(-t/.083)
        elif kind == 'hat':
            t = clock(.137)
            x = self.air(t, 6100, 13300) * np.exp(-t/.027)
        elif kind == 'rim':
            t = clock(.24)
            x = self.air(t, 800, 3900)*np.exp(-t/.016)+tone(594,t)*np.exp(-t/.028)
        else:
            raise ValueError(kind)
        self.lay(at, x * edge(t, .0005, .01), db, pan, .22 if kind != 'kick' else .03)

    def logo(self, at, key):
        # Shared brand cadence. Its metallic attack catches on the engine's second harmonic.
        self.smash(at, -12, key, 1.92)
        self.chord(at, [key+19, key+24, key+38], 1.9, -19, 'bell', .38, .011)
        self.chord(at, [key+12, key+19, key+28], 1.85, -22, 'brass')
        self.sweep(at, 1, -24, -1, False)

    def print_mix(self, decay):
        # Diffuse stereo reflections, separate early bounces for the garage and the club.
        out = self.dry.copy()
        t = clock(decay)
        for ch in (0, 1):
            ir = self.air(t, 150, 4500) * np.exp(-t*6/decay) * edge(t, .07, .09)
            ir /= np.linalg.norm(ir)
            ir[n(.017 + ch*.012)] += .42
            ir[n(.049 - ch*.006)] -= .21
            tail = signal.oaconvolve(self.room, ir)
            out[:, ch] += tail[:len(out)]
            if self.loop:
                out[:len(ir)-1, ch] += tail[len(out):]
        if self.loop:
            # Warm the filter at the wrap so sample 0 follows the final exhaust cycle.
            out = band(np.concatenate((out[-n(.3):], out)), 26, 17400)[n(.3):]
        else:
            out = band(out, 26, 17400) * edge(clock(self.duration), .001, .27)[:, None]
        # One clean break in each score, including the complete reverb return.
        lo, hi = self.silence
        rim = n(.026)
        fade = np.sin(np.linspace(0, np.pi*.5, rim))**2
        out[n(lo)-rim:n(lo)] *= fade[::-1,None]
        out[n(lo):n(hi)] = 0
        out[n(hi):n(hi)+n(.002)] *= np.linspace(0, 1, n(.002))[:,None]
        return out


def shout(mix, at, db):
    """The live game's own Heat 5 call (src/game/audio/radio/heat5.mp3, v117), over everything. The score,
    the engine and the sirens make room for it, and come back by the drop at 15.6 s."""
    data = subprocess.check_output(['ffmpeg','-nostdin','-v','error','-i',
        str(Path(__file__).resolve().parent/'sounds/heat5.mp3'),'-ac','2','-ar',str(SR),'-f','f32le','-'])
    x = np.frombuffer(data,'<f4').reshape(-1,2).astype(float)
    size = n(.03)
    level = ndimage.maximum_filter1d(np.abs(x).max(1),size)
    voiced = ndimage.uniform_filter1d((level > .05*level.max()).astype(float),n(.14))
    i = n(at)
    mix = mix.copy()
    mix[i:i+len(x)] *= (1-(1-amp(-9))*np.clip(voiced,0,1))[:,None]
    mix[i:i+len(x)] += amp(db)*ref(x)
    return mix


def dark():
    s = Session(32, 261)
    s.silence = (20.98, 21.6)
    # Rain across the lens, then the bass of the motor. No drums until cockpit.
    s.field(0, 5.17, -33, 'rain', .65, attack=.006, release=.61)
    for at, key, pan in [(.018,86,-.5), (.208,78,.38), (.87,74,.14),
                         (1.18,87,-.32), (1.92,76,.49), (2.62,83,-.32)]:
        t = clock(.112)
        ping = np.sin(phase(hz(key)*(1.42-.42*np.exp(-t/.009))))
        s.lay(at, (.36*s.air(t,1800,6600)+ping)*np.exp(-t/.016)*edge(t,.001,.01),
              -30 if at < .25 else -37, pan, .65)
    s.drive(-.38, [(0,1050),(.73,850),(.9,1190),(1.4,990),(2.31,1470),
                   (2.7,1010),(3.26,900)], -21, (-.24,.26), .24)
    s.click(1.295, -30, -.28, 3200)
    s.smash(1.3, -23, 30, .52)
    s.note(1.3, 73, 1.1, -32, 'bell', .24)
    s.sweep(2.19, .91, -34, -1)
    s.click(3.1, -27, .22, 2740)
    s.click(3.141, -33, -.5, 4710)
    s.chord(3.1, [66,73,80], 1.82, -29, 'bell')
    s.drive(3.06, [(0,1010),(.6,1430),(1.3,3850),(1.74,2320)], -21, (.37,-.05))
    s.click(4.8, -24, .16, 620, .02)
    s.drive(4.62, [(0,1670),(.3,1840),(1.04,2990),(1.57,4360),(1.92,4000)], -21)
    # A breath in F sharp minor becomes a 150 BPM motor rhythm.
    s.chord(.41, [42,49,68], 3.81, -33, 'bow')
    s.chord(3.21, [42,49,57,61], 3.34, -28, 'bow')
    for i, key in enumerate([61,68,69,66]):
        s.note(4.8 + .4*i, key, 1.2, -28+i, 'keys', (-1)**i*.37)
        s.drum(4.8 + .4*i, -28+i*2, 'kick')
    s.sweep(5.28, 1.12, -24)
    s.smash(6.4, -15, 30)
    s.asphalt(6.4, 3.65, -28)
    s.drive(6.28, [(0,3000),(.28,4260),(1.01,7000),(1.12,4630),
                   (2.28,7560),(2.377,5170),(3.38,6830)], -19, (-.26,.07))
    s.passby(8.92, -19, -1, 49)
    s.asphalt(9.41, 8.47, -29, wet=True)
    s.passby(9.64, -18, wet=True)
    s.drive(9.59, [(0,3350),(1.43,5200),(2.13,5790),(2.59,6100)], -23, -.35)
    s.passby(11.71, -23, -1, wet=True)
    s.drive(12, [(0,5910),(.15,4350),(1.85,5870),(3.29,7260)], -26, (.26,-.21))
    s.sweep(14.62, .58, -22)
    for i, at in enumerate([15.23,15.99,16.6,17,17.34]):
        s.passby(at, -27+i, (-1)**i, 67, 2.8, True)
    for j, (root, keys) in enumerate([(30,[49,57,64,68]), (26,[50,57,61,66]),
                                      (33,[52,59,61,68]), (28,[52,59,66,68])]):
        at = 6.4 + j*3.2
        span = 1.73 if j == 3 else 3.42
        s.chord(at-.16, keys, span, -24+j, 'bow')
        s.note(at, root, span, -19, 'bass')
        for k in range(4 if j == 3 else 8):
            s.drum(at+.4*k, -18 if k%4 == 0 else -23, 'kick' if k%4 != 2 else 'snare')
            if k in (0,3,6):
                s.note(at+.4*k, root+(12 if k == 3 else 0), .65, -19, 'pulse')
            for q in range(1 if not j else 2):
                idx = (2*k+q)%8
                s.note(at+.4*k+.2*q, keys[[0,2,3,1,2,0,1,3][idx]], .24, -33+j*1.7, 'pulse', .43*(-1)**idx)
                if j > 0:
                    s.drum(at+.4*k+.2*q, -40+1.7*j, 'hat', .36*(-1)**idx)
    s.chord(12.8, [45,52,57,64], 2.12, -20, 'brass')
    s.chord(15.2, [40,47,54,59], 2.3, -19, 'brass')
    for i in range(8):
        s.drum(16.8+i*.1, -30+i*.95, 'rim', (-1)**i*.14)
    # The car breathes out. Two detents then air in a gas strut.
    s.drive(17.28, [(0,4230),(.62,2820),(1.27,1130),(2.35,890)], -22, (.38,-.2))
    s.field(17.38, 3.48, -32, 'rain', 1.14)
    s.smash(17.6, -20, 30, .84)
    s.note(17.62, 69, 1.8, -26, 'bell', -.2)
    s.click(19.3, -21, -.41, 860, .022)
    s.click(19.36, -25, -.25, 2300)
    s.sweep(19.37, .79, -26, -1, False)
    s.sweep(19.65, 1.15, -21)
    s.chord(19.22, [49,52,57,64], 1.71, -23, 'bow')
    s.click(20.8, -18, 0, 600, .025)
    # Reveal. The rain and the city come back together.
    s.smash(21.6, -10, 26, 2.7)
    s.field(21.6, 7.44, -30, 'rain', .14, attack=.008)
    for i in range(7):
        s.click(21.603+.022*i, -26-i*.54, -.8+.26*i, 1700+i*390)
    s.chord(21.6, [38,45,50,54,61], 3.39, -17, 'brass')
    s.chord(21.6, [57,64,66,73,76], 3.49, -18, 'bow')
    s.chord(24.68, [45,52,56,61,68], 2.66, -22, 'bow')
    s.chord(27.14, [40,47,54,59,68], 1.94, -20, 'brass')
    for i, key in enumerate([73,80,81,78,76,73,71,68]):
        s.note(21.6+.4*i, key, 1.3, -23-.67*i, 'bell', .26*(-1)**i)
    for i in range(19):
        if i%4 in (0,3):
            s.note(21.6+i*.4, [26,33,28][(i>=8)+(i>=14)], .87, -19, 'bass')
        if i%2 == 0:
            s.drum(21.6+i*.4, -19, 'kick' if i%4 == 0 else 'snare')
    s.drive(24.64, [(0,1040),(1.15,900),(2.43,4170)], -23)
    for pan in (-.62,.62):
        s.click(24.81, -28, pan, 1200)
    s.drive(27.06, [(0,3480),(.8,5900),(1.34,7430),(1.44,5210),(2.1,6390)], -19, (.13,-.49))
    s.passby(27.51, -16, -1, 52, wet=True)
    s.sweep(28.41, .79, -25)
    s.logo(29.2, 33)
    return s.print_mix(1.98)


def heat():
    s = Session(21, 262, loop=True)
    s.silence = (15.6, 16)
    # Run-up starts at 20.45 and goes straight across the cut to frame zero.
    s.drive(-.55, [(0,2200),(.72,5530),(1.5,7300),(1.59,4790),(3.12,6720)], -18, (-.53,.23))
    s.asphalt(-.53, 4.62, -28)
    s.passby(.15, -14, 1, 51, 2.17)
    s.siren(.36, 2.21, -26, -1)
    s.drive(2.33, [(0,6400),(.39,4990),(1.5,7330),(1.93,2360)], -20, .26)
    # Slow exposure of the near miss. Grit and one bending horn take over the beat.
    s.sweep(3.43, .57, -22)
    t = clock(1.56)
    p = phase(164 * (1.06-.39*t/1.56))
    horn = np.tanh(1.25*np.sin(p) + .78*np.sin(1.263*p) + .45*np.sin(2*p))
    s.lay(3.96, horn*edge(t,.048,.39), -24, np.linspace(.78,-.51,len(t)), .32)
    s.passby(4.74, -19, -1, 11, 3.25)
    for at, db in [(4,-18),(4.16,-24),(4.99,-20),(5.15,-25)]:
        s.drum(at, db, 'kick')
    s.sweep(4.93, .57, -22)
    s.passby(5.6, -17, 1, 49)
    s.asphalt(5.51, 10.24, -28)
    s.drive(5.48, [(0,4730),(1.09,7290),(1.18,4540),(2.57,6970),
                   (2.66,4900),(3.64,6010)], -20, -.12)
    s.siren(6.34, 2.5, -29, 1, 2.3)
    # Strip links and the air over a narrow opening. No tyre blowout.
    for i in range(10):
        s.click(7.88+i*.029, -29, .76-i*.15, 3100-189*i, .019)
    s.passby(8.18, -20, -1, 57)
    t = clock(3.8)
    blades = (.5 + .5*tone(15.3, t))**3
    rotor = (.34+blades)*s.air(t, 60, 650)+.47*np.sin(phase(86+5*tone(.22,t)))
    s.lay(8.76, rotor*edge(t,.48,.55), -22, np.linspace(-.65,.56,len(t)))
    s.siren(9.42, 2.77, -28, -1, 1.32)
    s.drive(9.08, [(0,4830),(1.7,6450),(2.5,7320),(2.61,4900),(3.51,5580)], -23)
    s.passby(10.8, -18, 1, 42, 2.3)
    s.passby(11.58, -19, -1, 39, 2.8)
    s.drive(12.28, [(0,5600),(.6,6910),(.71,4740),(2.38,6260),(3.45,7550)], -20, -.18)
    # Dispatch cuts through on a narrow radio band with no dialogue.
    for at, pitch in [(13.03,1410),(13.145,1060),(15.17,990)]:
        s.note(at, 69+12*np.log2(pitch/440), .098, -28, 'keys', .27)
    for j, at in enumerate([13,13.29,13.5,13.86,14.19,14.32,14.8,15.15]):
        t = clock(.12+j%3*.065)
        s.lay(at, s.air(t, 770, 3030)*edge(t,.004,.052), -31, .28, .04)
    s.sweep(13.97, 1.62, -19, -1)
    s.passby(14.29, -18, -1, 60)
    s.passby(14.54, -18, 1, 63)
    # An off-beat synth bass at 120. The rhythm subdivides as the gaps shrink.
    for at, key in [(0,28),(2.5,28),(6,29),(9,28),(12.5,26),(16,28)]:
        s.smash(at, -15 if at != 16 else -10, key, 1.8 if at == 16 else 1.17)
        s.chord(at, [key+12,key+19,key+24], .83, -22 if at else -25, 'brass')
    for i in range(31):
        at = .5*i
        if 4 <= at < 5.5:
            continue
        key = [28,28,29,28,26][(i>=5)+(i>=12)+(i>=18)+(i>=25)]
        if at not in (0,2.5,6,9,12.5):
            s.drum(at, -19, 'snare' if i%4 == 2 else 'kick')
        s.note(at+.118, key, .29, -19, 'bass')
        if i%4 in [0,3]:
            s.note(at+.372, key+12, .18, -22, 'pulse', -.26)
        for j in range(2 if i<18 else 4):
            start = at + j/(4 if i<18 else 8)
            s.drum(start, -34 if j%2 else -37, 'hat', -.48 if j%2 else .4)
            if i>3 and (j%2 or i%3):
                s.note(start, key+[24,19,31,27,24,31,36,19][(i*2+j)%8], .2,
                       -28 if i<25 else -26, 'pulse', (-1)**i*.43)
    s.chord(11.74, [47,54,59,62], 1.35, -26, 'bow')
    s.chord(12.52, [50,57,64,65], 3.16, -21, 'bow')
    # The first jet arrives exactly on 16. Another crosses a few frames later.
    s.field(16, 2.39, -16, 'jets', .91, attack=.005, release=.86)
    s.sweep(16.26, .93, -19, -1, False)
    s.drive(16.06, [(0,7100),(.42,5440),(1.57,4170)], -23, (.23,-.38))
    s.chord(16, [40,47,52,55,62], 1.39, -20, 'brass')
    s.logo(17.5, 28)
    s.sweep(19.89, 1.11, -25)
    return shout(s.print_mix(1.23), 12.5, -5)


def friday():
    s = Session(24, 263)
    s.silence = (10.9, 11.2)
    # The door exchange gets a straight-faced heist cue. Its bass expects
    # an answer, but Security gets one dry rim knock instead.
    s.field(0, 4.83, -33, 'murmur', .76, attack=.003)
    s.smash(0, -20, 31, .78)
    s.chord(.02, [46,53,57,62], .65, -22, 'keys', strum=.034)
    for i, key in enumerate([31,38,43]):
        s.note(i*.5, key, .44, -21, 'bass')
    s.note(1.29, 74, .64, -27, 'bell', .2)
    s.drum(1.9, -23, 'rim', -.22)
    s.click(2.45, -34, .37, 3210)
    s.note(2.478, 84, .77, -33, 'bell', .37)
    s.note(3.71, 37, .36, -22, 'bass')
    s.note(4.01, 38, .33, -20, 'bass')
    s.sweep(4.02, .48, -27)
    # Doors open on a wider room. A shuffled band picks up his walk.
    s.field(4.37, 6.58, -25, 'murmur', .25)
    s.field(4.69, 6.14, -31, 'murmur', 1.56, pan=-.53)
    for i, (key, chord) in enumerate([(31,[53,58,62,69]),(36,[52,58,62,67]),
                                       (34,[53,57,62,65]),(38,[54,60,63,69])]):
        at = 4.5 + 2*i
        s.note(at, key, .59, -19, 'bass')
        s.chord(at+.025, chord, .72, -22, 'keys', strum=.024)
        if i < 3:
            for x, k in [(.72, 12), (1.035, 7), (1.79, 10)]:
                s.note(at+x, key+k, .21, -22, 'bass', -.08)
            s.chord(at+1.273, chord, .285, -23, 'brass')
    for beat in range(13):
        at = 4.5+beat*.5
        s.drum(at, -22 if beat%2 else -20, 'snare' if beat%2 else 'kick')
        for delay in [0, .303]:
            s.drum(at+delay, -34 if delay else -31, 'hat', .23)
    for i, key in enumerate([70, 74, 79, 77, 74, 69]):
        s.note(5.04+[0,.23,.46,1,1.3,1.49][i], key, .46, -27, 'keys', .36)
    # A tiny two-stroke shutter comes back much louder in the last gag.
    s.shutter(8.23, -22, .27)
    s.chord(8.42, [46,53,62,69], 2.59, -24, 'bow')
    for i in range(9):
        s.drum(9.55+i*(.177-.005*i), -35+i*1.3, 'rim', .19*(-1)**i)
    s.sweep(9.38, 1.5, -24)
    # Go straight into the body of the cheer on the frame the TV scores.
    s.smash(11.2, -16, 31, .68)
    s.field(11.2, 3.15, -14, 'cheer', .22, attack=.002, release=.8)
    s.click(11.21, -24, -.23, 930)
    s.chord(11.22, [43,50,58,62], .62, -19, 'brass')
    s.chord(11.98, [46,53,60,65], .285, -23, 'brass')
    s.field(12.91, 1.93, -29, 'murmur', 4.4)
    s.note(13.26, 47, .28, -23, 'bass')
    s.note(13.58, 46, .28, -23, 'bass')
    s.note(13.94, 43, .47, -21, 'bass')
    s.drum(14.25, -27, 'rim')
    # His exit switches the same band to a chase, then it runs out of road.
    s.siren(14.5, 2.27, -24, 1, 1.3)
    s.passby(15.52, -20, -1, 35, wet=True)
    s.asphalt(15.69, 3.56, -26, wet=True)
    s.drive(15.83, [(0,1600),(.54,4200),(1.56,7300),(1.67,4930),(2.48,6700),
                    (3.35,3300)], -19, (-.18,.21))
    for i, key in enumerate([31,43,41,38,36,43,46,38]):
        at = 14.5 + i*.5
        s.note(at, key, .31, -22, 'bass')
        s.drum(at, -22, 'snare' if i%2 else 'kick')
        s.drum(at+.28, -31, 'hat', -.38)
        if i in (0,3,5,7):
            s.chord(at, [50,57,62,65], .285, -22, 'brass')
    s.siren(17.23, 1.75, -28, -1, 2.1)
    t = clock(.49)
    s.lay(18.87, np.sin(phase(960*np.exp(-t*3)))*edge(t,.006,.24), -27, -.12)
    s.drum(19.34, -28, 'rim')
    s.field(19.07, 2.39, -36, 'murmur', 1.2)
    s.chord(20.31, [55,62,69], .47, -30, 'keys', strum=.061)
    s.shutter(20.9, -15, -.08)
    s.note(20.96, 86, .44, -26, 'bell', .37)
    s.logo(21.5, 31)
    s.chord(21.51, [53,57,62,67], .78, -21, 'keys')
    return s.print_mix(.84)



def measure(x):
    """Use the EBU meter's input readings. Discard its automatically remixed output."""
    cmd = ['ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-f', 'f32le',
           '-ar', str(SR), '-ac', '2', '-i', '-', '-af',
           'loudnorm=I=-14:TP=-2:LRA=20:print_format=json', '-f', 'null', '-']
    result = subprocess.run(cmd, input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    log = result.stderr.decode('utf8', 'replace')
    report = json.loads(log[log.rindex('{'):log.rindex('}')+1])
    return float(report['input_i']), float(report['input_tp'])


def master(x, loop):
    if not np.isfinite(x).all() or not np.any(x):
        raise ValueError('Empty or invalid mix')
    # Two linked gain contours. The first catches very short peaks, the second
    # gently ramps down into a passage of sustained high peaks. The edges of
    # the second trailer share the same envelope across the loop point.
    mode = 'wrap' if loop else 'nearest'
    peak = ndimage.maximum_filter1d(np.abs(x).max(1), n(.018), mode=mode)
    gain = -14 - measure(x)[0]
    ceiling = -2.55
    for _ in range(6):
        limit = amp(ceiling-gain)
        g = np.minimum(1., limit / np.maximum(peak, 1e-12))
        short = ndimage.uniform_filter1d(g, n(.006), mode=mode)
        wide = ndimage.uniform_filter1d(g, n(.092), mode=mode)
        y = x * (amp(gain) * np.minimum(short, wide))[:, None]
        if np.abs(y).max() >= 1:
            raise ValueError('PCM overflow')
        pcm = np.rint(32767*y).astype('<i2')
        integrated, true_peak = measure(pcm/32768)
        if abs(integrated + 14) <= .14 and true_peak <= -2.1:
            break
        gain += np.clip(-14 - integrated, -5, 5)
        ceiling -= max(0., true_peak + 2.24)
    if abs(integrated + 14) > .25 or true_peak > -2:
        raise ValueError(f'Master outside tolerance: {integrated} LUFS, {true_peak} dBTP')
    print(f'{len(pcm)/SR:.3f} s  {integrated:.2f} LUFS-I  {true_peak:.2f} dBTP', file=sys.stderr)
    return pcm


def main():
    films = {'T1': dark, 'T2': heat, 'T3': friday}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('title', choices=films)
    parser.add_argument('wav', help='Output path, or - for stdout')
    parser.add_argument('--clip', nargs=2, type=float, metavar=('START','END'),
                        help='Independently master a pilot excerpt. Both times are seconds.')
    args = parser.parse_args()
    mix = films[args.title]()
    if args.clip:
        lo, hi = map(n, args.clip)
        if not 0 <= lo < hi <= len(mix) or hi-lo < n(.4):
            parser.error('Clip must be within the cut and at least 0.4 seconds long')
        mix = mix[lo:hi] * edge(np.arange(hi-lo)/SR, .002, .024)[:,None]
    pcm = master(mix, args.title == 'T2' and not args.clip)
    out = io.BytesIO()
    with wave.open(out, 'wb') as wav:
        wav.setparams((2, 2, SR, 0, 'NONE', 'not compressed'))
        wav.writeframes(pcm.tobytes())
    if args.wav == '-':
        sys.stdout.buffer.write(out.getvalue())
    else:
        Path(args.wav).write_bytes(out.getvalue())


if __name__ == '__main__':
    main()
