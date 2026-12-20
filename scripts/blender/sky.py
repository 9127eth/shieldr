"""Generate a seamless height/cloud/light map and a deep sky for the orbital view.
Uses Blender's bundled NumPy. Sharp packs the two RGB arrays into WebP.
"""
import numpy as np
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[2]
target = root / 'public/assets/orbital'
target.mkdir(exist_ok=True, parents=True)
random = np.random.default_rng(7625)


def save(name, rgb, lossless=False):
    with TemporaryDirectory() as tmp:
        raw = Path(tmp) / 'texture.rgb'
        np.uint8(np.clip(rgb*255,0,255)).tofile(raw)
        run(['node','--input-type=module','-e',"""
            import sharp from 'sharp';
            import { readFileSync } from 'node:fs';
            const [file, out, w, h, exact] = process.argv.slice(1);
            await sharp(readFileSync(file), { raw:{width:+w,height:+h,channels:3} })
                .webp({ quality:94, lossless:exact==='True' }).toFile(out);
        """,str(raw),str(target/(name+'.webp')),str(rgb.shape[1]),str(rgb.shape[0]),str(lossless)],cwd=root,check=True)


def smooth(t):
    t = np.clip(t,0,1)
    return t*t*(3-2*t)


def noise(x,y,n):
    # Tile longitude at 2:1. Padding in latitude is periodic too, for domain warps.
    table = random.standard_normal((n,2*n), dtype=np.float32)
    a,b = x*n,y*n
    i,j = np.floor(a).astype('i'),np.floor(b).astype('i')
    u,v = smooth(a-i.astype('f')),smooth(b-j.astype('f'))
    def row(k):
        return table[k,i%(n*2)]*(1-u) + table[k,(i+1)%(n*2)]*u
    return row(j%n)*(1-v)+row((j+1)%n)*v


def fbm(x,y,n,octaves,decay=.59):
    return sum(decay**i * noise(x,y,n<<i) for i in range(octaves))


def world():
    y,x = np.mgrid[:1024,:2048].astype('f')/1024
    coast = fbm(x,y,4,9,.67)
    land = fbm(x+.072*coast,y+.04*coast,5,7,.66)
    height = .405 + land*.18 + .095*coast
    poles = smooth((np.abs(y-.5)-.375+.023*land)*10)
    height = height*(1-poles)+poles
    light = smooth((fbm(x,y,21,4,.84)-.85)*.86)*smooth((height-.46)*14)*smooth((.95-height)*4)
    light = np.clip(light*random.random(x.shape,dtype=np.float32)**4*2,0,1)
    wind = .062*fbm(x,y*1.7,4,6)
    air = fbm(x*2+wind,y*3+wind,4,8,.69)
    clouds = smooth((air-.16)*.68)
    # Quantize before lossless encoding. Lossy WebP subsamples color, which
    # would bleed the three independent data channels into one another.
    channels = np.stack([height,clouds,light],axis=-1)
    steps = np.array([64,64,16],dtype='f')
    save('haven',np.round(channels*steps)/steps,True)


def sky():
    y,x = np.mgrid[:1152,:2048].astype('f')/1152
    wave = fbm(x,y,4,7)
    arms = fbm(x+.043*wave,y+.064*wave,6,8,.67)
    veins = fbm(x-.036*arms,y+.033*arms,10,7,.72)
    d = y-.975+x*.51 + .16*np.sin(5.7*x) + .057*arms
    gas = np.exp(-3.7*abs(d)) * (.5+.23*arms+.17*veins)
    thin = np.exp(-11*abs(d-.12)) * (.38+.29*veins)
    hot = np.clip(gas+.5*thin,0,2)
    color = np.stack([.018+.1*hot**2, .03+.22*hot, .075+.36*hot],axis=-1)
    mist = np.maximum(0,(wave+.31*veins+.35)*.11)
    violet = np.exp(-4*abs(d+.27))
    color += (mist*violet)[:,:,None]*[.67,.27,1.06]
    color += (.05*mist+.15*np.maximum(0,thin))[:,:,None]*[.35,1,1]
    color += random.standard_normal(x.shape+(1,),dtype=np.float32)*.004
    save('drift',color)


world()
sky()
