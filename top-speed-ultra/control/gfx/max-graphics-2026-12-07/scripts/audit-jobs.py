# The max-graphics pass: writes the audit's job list (audit-jobs.json) for shoot.mjs: the whole network's places and
# all six cars, Retro Low first, then Ultra; phone upright and sideways; day, sunset, night; clear and wet.
import json, os
P = {  # place: road, metres along it, lane
    'i405n-wall': ('I-405 North', 11500, 3), 'i405s-73split': ('I-405 South', 27700, 3),
    'i5n-hill': ('I-5 North', 34460, 2), 'i5n-405split': ('I-5 North', 40800, 3), 'i5s-coast': ('I-5 South', 91000, 2), 'i5s-crush': ('I-5 South', 31300, 3),
    '91e-55': ('CA-91 East', 31300, 2), '91e-canyon': ('CA-91 East', 62000, 2), '91w-241': ('CA-91 West', 31300, 3),
    '55n-5': ('CA-55 North', 12650, 2), '55s-405': ('CA-55 South', 17250, 2),
    '57n-91': ('CA-57 North', 6650, 2), '57n-brea': ('CA-57 North', 20200, 1),
    '22e-curve': ('CA-22 East', 3250, 1), '22e-crush': ('CA-22 East', 18950, 2),
    '73n-summit': ('CA-73 North', 14300, 1), '73s-coast': ('CA-73 South', 21000, 1), '73n-405': ('CA-73 North', 28200, 1),
    '133s-canyon': ('CA-133 South', 6400, 0), '133n-end': ('CA-133 North', 7700, 0),
    '241n-summit': ('CA-241 North', 35000, 0), '241n-grade': ('CA-241 North', 39100, 0), '241s-261': ('CA-241 South', 9100, 1),
    '261s': ('CA-261 South', 3080, 0),
}
def fr(place, cam='chase', time='day', weather='clear', car=None, name=None, **kw):
    label, s, lane = P[place]
    d = {'name': name or '-'.join(x for x in (place, None if cam == 'chase' else cam, None if time == 'day' else time, None if weather == 'clear' else weather, car) if x), 'label': label, 's': s, 'lane': lane, 'cam': cam, 'time': time, 'weather': weather}
    if car: d['car'] = car
    d.update(kw); return d
CARS = ['rossini-brio', 'rossini-gt', 'vela-e', 'rossini-corsa', 'rossini-scarlatta', 'oc-hyper']   # Folata, GT, Vela E, Tempesta, Rovente, OC Hypercar
day_all = [fr(p) for p in P]
looks = [fr('73n-summit', time='sunset'), fr('91e-canyon', time='sunset'), fr('i5s-coast', time='sunset'), fr('22e-crush', time='sunset'),
         fr('241n-summit', time='night'), fr('22e-crush', time='night'), fr('55n-5', time='night'), fr('73s-coast', time='night'), fr('i5s-crush', time='night', density='heavy'),
         fr('91e-canyon', weather='rain'), fr('73n-summit', weather='mist'), fr('22e-crush', time='night', weather='rain'), fr('i5n-hill', weather='fog'), fr('55n-5', time='sunset', weather='rain')]
side = ['i5n-405split', '91e-canyon', '22e-crush', '73n-summit', '241n-summit', 'i5s-coast', '55n-5', '57n-brea']
side_f = [fr(p) for p in side] + [fr('22e-crush', time='night'), fr('73n-summit', time='sunset'), fr('241n-summit', time='night'), fr('91e-canyon', weather='rain'), fr('55n-5', time='night', weather='rain')]
ultra = ['i5n-hill', 'i5s-coast', '91e-55', '91e-canyon', '55n-5', '57n-brea', '22e-crush', '73n-summit', '73s-coast', '133s-canyon', '241n-summit', '241s-261', 'i405s-73split']
ultra_f = [fr(p) for p in ultra] + [fr('73n-summit', time='sunset'), fr('91e-canyon', time='sunset'), fr('22e-crush', time='sunset'), fr('i5s-coast', time='sunset'),
           fr('241n-summit', time='night'), fr('22e-crush', time='night'), fr('55n-5', time='night'), fr('73s-coast', time='night'),
           fr('91e-canyon', weather='rain'), fr('22e-crush', time='night', weather='rain'), fr('73n-summit', weather='mist'), fr('55n-5', time='sunset', weather='rain')]
ultra_side = [fr(p) for p in ('22e-crush', '73n-summit', '91e-canyon', '241n-summit')] + [fr('22e-crush', time='night'), fr('73n-summit', time='sunset'), fr('22e-crush', time='night', weather='rain')]
def cars(hours, cams, place='i405n-wall', extra=()):
    o = []
    for c in CARS:
        for t in hours:
            for cam in cams: o.append(fr(place, cam=cam, time=t, car=c, name=f'{c}-{cam}-{t}', traffic='none' if cam != 'cockpit' else 'seed'))
    return o + list(extra)
# Ultra's frames take minutes each under SwiftShader: one session, the hours and the cars interleaved, most telling first
def car1(c, cam, t, place='i405n-wall'): return fr(place, cam=cam, time=t, car=c, name=f'{c}-{cam}-{t}', traffic='none' if cam != 'cockpit' else 'seed')
ultra_first = [fr('i5n-hill'), fr('22e-crush', time='night'), fr('73n-summit', time='sunset'), fr('91e-canyon', weather='rain'), car1('rossini-gt', 'chase', 'day'), car1('oc-hyper', 'chase', 'day'), car1('rossini-scarlatta', 'chase', 'day'),
  car1('rossini-gt', 'chase', 'night'), car1('oc-hyper', 'chase', 'night'), fr('241n-summit'), fr('55n-5', time='night'), fr('22e-crush'), fr('22e-crush', time='night', weather='rain'),
  car1('rossini-brio', 'chase', 'day'), car1('vela-e', 'chase', 'day'), car1('rossini-corsa', 'chase', 'day'), car1('rossini-gt', 'hood', 'day'), car1('rossini-gt', 'cockpit', 'day'), car1('oc-hyper', 'cockpit', 'day'),
  fr('i5s-coast', time='sunset'), fr('73s-coast'), fr('91e-canyon', time='sunset'), fr('241n-summit', time='night'), car1('rossini-scarlatta', 'chase', 'night'), car1('vela-e', 'chase', 'night'),
  fr('57n-brea'), fr('133s-canyon'), fr('73n-summit', weather='mist'), car1('rossini-gt', 'chase', 'sunset', '73n-summit'), car1('oc-hyper', 'chase', 'sunset', '73n-summit')]
jobs = {
    'up-first': {'look': 'ultra', 'landscape': 0, 'frames': ultra_first},
    'rp-net': {'look': 'retro', 'landscape': 0, 'frames': day_all}, 'rp-looks': {'look': 'retro', 'landscape': 0, 'frames': looks},
    'rl-net': {'look': 'retro', 'landscape': 1, 'frames': side_f},
    'up-net': {'look': 'ultra', 'landscape': 0, 'frames': ultra_f}, 'ul-net': {'look': 'ultra', 'landscape': 1, 'frames': ultra_side},
    'rp-cars': {'look': 'retro', 'landscape': 0, 'frames': cars(['day'], ['chase', 'hood', 'cockpit']) + cars(['night'], ['chase']) + cars(['sunset'], ['chase'], place='73n-summit')},
    'up-cars': {'look': 'ultra', 'landscape': 0, 'frames': cars(['day'], ['chase', 'hood', 'cockpit']) + cars(['night'], ['chase']) + cars(['sunset'], ['chase'], place='73n-summit') + [fr('22e-crush', weather='rain', car=c, name=f'{c}-chase-rain') for c in CARS]},
    'ul-cars': {'look': 'ultra', 'landscape': 1, 'frames': cars(['day'], ['chase', 'cockpit'])},
    'rl-cars': {'look': 'retro', 'landscape': 1, 'frames': cars(['day'], ['chase', 'cockpit'])},
}
json.dump(jobs, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit-jobs.json'), 'w'), indent=1)
print({k: len(v['frames']) for k, v in jobs.items()}, sum(len(v['frames']) for v in jobs.values()))
