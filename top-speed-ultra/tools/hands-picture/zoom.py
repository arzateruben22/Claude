import sys
from PIL import Image
P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/'
a=Image.open(P+sys.argv[1]+'/day-s.png').convert('RGB'); s=Image.new('RGB',(1800,1000)); s.paste(a.crop((480,920,800,1340)).resize((890,1000),3),(0,0)); s.paste(a.crop((1110,920,1430,1340)).resize((890,1000),3),(905,0)); s.save(P+sys.argv[1]+'z.png')
