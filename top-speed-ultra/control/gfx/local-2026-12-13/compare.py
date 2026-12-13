"""Validate frozen camera pairs and save raw counts. Run from the game root."""
import csv
import json
import struct
from pathlib import Path

out = Path('tests/out/local')
here = Path(__file__).parent
def read_pass(tag):
    table = {}
    for quality in ('retro','ultra'):
        for extra in ('','gallery-'):
            name = f'{tag}-{extra}{quality}.log'
            for line in (out / name).read_text().splitlines():
                if not line.startswith(quality+'-'):
                    continue
                frame, data = line.split(' ',1)
                assert frame not in table
                table[frame] = json.loads(data)
                img = out / tag / (frame+'.png')
                with img.open('rb') as file:
                    header = file.read(24)
                    assert header[:8] == b'\x89PNG\r\n\x1a\n'
                    table[frame]['size'] = struct.unpack('>2I',header[16:])
    return table

def main():
    before,after = read_pass('before'), read_pass('final')
    assert len(before)==50 and before.keys()==after.keys()
    with (here / 'cameras.csv').open('w') as f:
        w = csv.writer(f,lineterminator='\n')
        w.writerow(['frame','road_id','x_m','z_m','heading_rad','width_px','height_px','traffic','calls_before','calls_after','triangles_before','triangles_after'])
        for key,a in before.items():
            b=after[key]
            assert a['tiles']==25 and a['style']==key.startswith('retro-')
            for field in ('id','x','z','h','path','quality','tiles','style','traffic','size'):
                assert a[field]==b[field],(key,field,a[field],b[field])
            w.writerow([key,a['id'],a['x'],a['z'],a['h'],*a['size'],a['traffic'],a['calls'],b['calls'],a['tris'],b['tris']])
    print('Matched',len(before),'pairs')
    for kind in ('calls','tris'):
        delta = [after[k][kind]-v[kind] for k,v in before.items()]
        print(kind,'range',min(delta),max(delta),'lower/same/higher',sum(v<0 for v in delta),delta.count(0),sum(v>0 for v in delta))
    base,final=[],[]
    for rows,path in [(base,'tests/out/finish/tiles-final.csv'),(final,'tests/out/local/tiles-final.log')]:
        with open(path) as f:
            values=csv.reader(f)
            next(values)
            rows.extend([list(map(int,r)) for r in values])
    assert len(base)==len(final)==37
    with (here / 'tiles.csv').open('w') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(['path','bytes_before','bytes_after','triangles_before','triangles_after'])
        for a,b in zip(base,final):
            assert a[0]==b[0] and a[3]==b[3]==25 and a[1]>b[1]
            w.writerow([a[0],a[1],b[1],a[2],b[2]])
        print('37/37 windows smaller. Peak in bytes',max(r[1] for r in base),max(r[1] for r in final))
        print('Triangle totals',sum(r[2] for r in base),sum(r[2] for r in final))

if __name__=='__main__':
    main()
