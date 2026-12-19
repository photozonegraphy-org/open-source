"""Make controlled test pairs from 160px RGB crops using independent spatial integration."""
from pathlib import Path
from io import BytesIO
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import convolve

base=Path(sys.argv[1])
rng=np.random.default_rng(3991)
out=base/'motion'
out.mkdir(exist_ok=True)
for i,path in enumerate(sorted(base.glob('*.rgba'))):
    a=np.frombuffer(path.read_bytes(),dtype=np.uint8).reshape(160,160,4)
    angle=(i*37)%180
    length=[4,6,8,11,15,20,27][i%7]
    t=np.linspace(-.5,.5,1001)*length
    theta=angle*np.pi/180
    x=t*np.cos(theta)+16
    y=t*np.sin(theta)+16
    k=np.zeros((33,33))
    for u in [0,1]:
        for v in [0,1]:
            xx=x.astype(int)+u
            yy=y.astype(int)+v
            np.add.at(k,(yy,xx),(1-abs(x-xx))*(1-abs(y-yy)))
    k=k/k.sum()
    rendered=convolve(a[:,:,:3].astype(float),k[:,:,None],mode='mirror')
    for mode,pix in [('clean',rendered),('jpeg',rendered+rng.normal(0,1.2,size=rendered.shape))]:
        rgb=Image.fromarray(np.clip(pix.round(),0,255).astype(np.uint8))
        if mode=='jpeg':
            f=BytesIO()
            rgb.save(f,'JPEG',quality=90)
            f.seek(0)
            rgb=Image.open(f)
        (out/(mode+'-'+path.name)).write_bytes(rgb.convert('RGBA').tobytes())
