"""The L of the sign as img/mark.svg. python mark.py (needs fonttools and brotli)"""
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
import glob, os
S=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '')
f=TTFont(glob.glob(S+'fonts/manufacturing*.woff2')[0]); g=f.getGlyphSet(); n=f.getBestCmap()[ord('L')]
b=BoundsPen(g); g[n].draw(b); x0,y0,x1,y1=b.bounds; k=66/(y1-y0); w=(x1-x0)*k
if w>70: k*=70/w; w=70
h=(y1-y0)*k; p=SVGPathPen(g, ntos=lambda v: ('%.1f'%v).rstrip('0').rstrip('.')); g[n].draw(TransformPen(p,(k,0,0,-k,50-w/2-x0*k,50+h/2+y0*k)))
open(S+'img/mark.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="#17594A" d="M0 0h100v100H0z"/><path fill="#FBFCF7" d="%s"/></svg>\n'%p.getCommands())
