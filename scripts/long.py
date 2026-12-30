"""Lays a tall phone capture beside a laptop one: python3 scripts/long.py OUT phone laptop"""
import sys
from PIL import Image
o,p,q=sys.argv[1:4]; H=1500
a=Image.open(f'.shots/{p}.png').convert('RGB'); b=Image.open(f'.shots/{q}.png').convert('RGB')
cols=[a.crop((0,y,a.width,min(a.height,y+H))) for y in range(0,a.height,H)]
b=b.resize((round(b.width*H/b.height),H)) if b.height>H else b
s=Image.new('RGB',(sum(c.width+10 for c in cols)+b.width,H),'white'); x=0
for c in cols+[b]: s.paste(c,(x,0)); x+=c.width+10
s.save(f'.shots/{o}.png'); print(a.size,b.size)
