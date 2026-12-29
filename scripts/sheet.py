import sys
from PIL import Image
o,*f=sys.argv[1:]
h=900
im=[Image.open(f'.shots/{x}.png').convert('RGB') for x in f]
im=[i.resize((round(i.width*h/i.height),h)) if i.height!=h else i for i in im]
s=Image.new('RGB',(sum(i.width+8 for i in im),h),'white');x=0
for i in im: s.paste(i,(x,0));x+=i.width+8
s.save(f'.shots/{o}.png')
