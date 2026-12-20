"""Rebuild the three original, pre-rendered routes. No runtime renderer or fonts."""
import json
from pathlib import Path
from math import sin, cos, pi
from random import Random
from PIL import Image, ImageDraw, ImageColor

root = Path(__file__).parent
W, H, S = 840, 234, 3


def project(x, z, h):
    # Elevated camera looking along +z. Near platforms occupy a wider field.
    scale = 900 / (900 + z)
    return (420 + x * scale, 42 + (150 - h) * scale - z * .34 * scale)


def poly(pts, fill):
    pen.polygon([(round(x*S), round(y*S)) for x,y in pts], fill)


def shade(color, factor):
    return tuple(min(255,round(v*factor)) for v in ImageColor.getrgb(color))


def disk(x,y,r,fill):
    pen.ellipse(((x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S),fill)


def solid(x,z,h,w,depth,bottom,color,n=4):
    # Top and visible vertical faces, ordered far to near.
    theta = pi/n
    ring = [(x+w*cos(2*pi*i/n+theta)/cos(theta)/2,
             z+depth*sin(2*pi*i/n+theta)/2/sin(theta) if n==4 else
             z+depth*sin(2*pi*i/n+theta)/2) for i in range(n)]
    roof = [project(a,b,h) for a,b in ring]
    floor = [project(a,b,bottom) for a,b in ring]
    for i in range(n):
        a,b = roof[i-1],roof[i]
        if (b[0]-a[0])*(floor[i][1]-a[1]) < (b[1]-a[1])*(floor[i][0]-a[0]):
            continue
        poly([a,b,floor[i],floor[i-1]],shade(color,.46+.16*cos(2*pi*i/n)))
    poly(roof,color)


def pine(x,y,u):
    poly([(x-u*.12,y),(x+u*.12,y),(x,y-u)],'#143458')
    for j in (0,.4):
        top=(x,y-u*(1.55+j))
        foot=(x,y-u*(.14+j))
        poly([top,(x-u*.55,foot[1]),foot],'#4DAD97')
        poly([top,(x+u*.55,foot[1]),foot],'#1E6A75')


def sky(sky, far, near, sea):
    pen.rectangle((0,0,W*S,H*S),sky)
    rng=Random(81)
    disk(157,50,37,'#FFDF93')
    for layer,color in enumerate([far,near]):
        for i in range(-1,13):
            x=i*82+layer*38
            y=rng.randrange(16,87)+layer*37
            poly([(x-125,151),(x,y),(x+118,151)],color)
            poly([(x-43,151),(x,y),(x+118,151)],shade(color,.89))
    poly([(0,141),(W,141),(W,H),(0,H)],sea)
    for _ in range(84):
        x,y=rng.randrange(W),rng.randrange(141,H)
        pen.line((x*S,y*S,(x+rng.randrange(7,42))*S,y*S),shade(sea,1.18),S*2)


def route(mode):
    if mode=='main':
        sky('#93D6E8','#78B5C9','#4E8DAE','#245478')
        positions=[(352-57*i,8+14*i,2.1*i) for i in range(15)]
        n=4
    elif mode=='mistakes':
        sky('#FFD3A7','#DC938C','#AD617D','#513967')
        positions=[(355-55*i,108-84*cos(i*pi/4),11) for i in range(15)]
        n=6
    else:
        sky('#AFE6CF','#73B3A3','#39868B','#16506A')
        positions=[(290-158*i,25+38*i,4*i) for i in range(5)]
        n=10
    for i in range(5):
        pine(795+i*14,154+i*9,33+i*7)
    if mode=='skill':
        for i in range(4):
            x,z,h=positions[i]
            solid(x-74,z+17,h-17,120,31,h-26,'#BC9071')
    for i in sorted(range(len(positions)), key=lambda i:-positions[i][1]):
        x,z,h=positions[i]
        w=56 if mode!='skill' else 103
        color=['#9BFAE3','#FFE389','#FFAC89'][i//5] if mode=='main' else ('#FFE9B3' if mode=='mistakes' else '#ACF3E2')
        solid(x,z,h-14,w*.72,48,-140,'#637FA5',n)
        solid(x,z,h-6,w,65,h-28,'#24416B',n)
        solid(x,z,h,w,65,h-14,color,n)
        solid(x,z,h+1,w*.70,43,h,'#FCFFEA',n)
        if mode=='skill':
            solid(x,z,h+2,w*.46,24,h+1,'#44B8A7',n)
    x,z,h=positions[-1]
    # The arch sits just behind the last tile.
    for sign in (-1,1):
        solid(x+sign*32,z+33,h+51,12,16,h-9,'#F9BC56')
    solid(x,z+33,h+61,82,20,h+48,'#FFE29A')
    for i in range(3):pine(5+i*19,228,50-i*9)
    image.resize((W,H),Image.Resampling.LANCZOS).quantize(192).save(root/(mode+'.png'),optimize=True)
    return [[round(x/W,5),round(y/H,5)] for x,y in [project(*p) for p in positions]]


pins={}
for key in ('main','mistakes','skill'):
    image=Image.new('RGB',(W*S,H*S))
    pen=ImageDraw.Draw(image)
    pins[key]=route(key)
(root/'anchors.json').write_text(json.dumps(pins,indent=2)+'\n')
