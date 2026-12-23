"""The airliner over El Segundo, from straight above.   python jet.py <out.png>   (towebp.py puts it on the sheet)"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sights import *
auto.SUN = Vector((-.62, .56, 1.3)).normalized(); jet(); light(); picture(sys.argv[1], 38, 36, 4, 48, 4, ground=False)
