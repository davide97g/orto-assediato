# /// script
# dependencies = ["pillow"]
# ///
import sys,glob
from PIL import Image
fs=sorted(glob.glob(sys.argv[1]+'/*.png')); fs=[f for f in fs if 'backdrop' not in f]
W=1800; x=y=0; rowh=0; ims=[]
for f in fs:
    im=Image.open(f); 
    if x+im.width>W: x=0; y+=rowh+10; rowh=0
    ims.append((im,x,y)); x+=im.width+10; rowh=max(rowh,im.height)
out=Image.new('RGBA',(W,y+rowh),(60,60,60,255))
for im,x,y in ims: out.alpha_composite(im,(x,y))
out.save(sys.argv[2])
