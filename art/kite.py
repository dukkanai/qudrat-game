"""Generate the original faceted valley and folded paper kite at 3x."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).parent
S = 9


def canvas(w, h):
    global image, draw
    image = Image.new("RGBA", (w*S, h*S))
    draw = ImageDraw.Draw(image)


def save(name):
    image.resize((image.width//3, image.height//3), Image.Resampling.LANCZOS).save(
        root / f"kite{name}.png", optimize=True)


def poly(color, *pts):
    draw.polygon([(round(x*S), round(y*S)) for x, y in pts], "#" + color)


def oval(color, x, y, w, h):
    draw.ellipse(((x-w)*S, (y-h)*S, (x+w)*S, (y+h)*S), "#" + color)


def line(color, width, *pts):
    draw.line([(round(x*S), round(y*S)) for x, y in pts], "#" + color,
              width=round(width*S), joint="curve")


canvas(320, 220)
for i in range(165*S):
    f = i/(165*S)
    c = tuple(round(a+(b-a)*f) for a,b in zip((86,187,235),(255,245,209)))
    draw.line([(0,i),(320*S,i)], fill=c+(255,))
for r,c in [(30,"A5E0F5"),(24,"FFF2BD"),(21,"FFCB51"),(19,"FFDF77")]:
    oval(c, 50, 39, r, r)


def cloud(x,y,s):
    for drop,c in [(4,"BADFEE"),(2,"E5F8FF"),(0,"FFFDF4")]:
        for dx,dy,w,h in [(0,0,31,4),(-13,-3,10,7),(0,-7,11,11),(12,-4,9,7)]:
            oval(c,x+dx*s,y+(dy+drop)*s,w*s,h*s)


cloud(22,57,1.18)
cloud(308,73,1.32)
cloud(225,53,.54)
cloud(85,106,.55)
cloud(11,99,.8)
poly("B7DFE4",(0,117),(42,105),(85,132),(122,116),(151,137),(190,111),(240,132),(320,82),(320,170),(0,170))


def mountain(x,y,w,b,lit,mid,dark,ice):
    peak=(x,y)
    a=(x-w,b)
    d=(x+w,b)
    ridge=(x-.19*w, y+.52*(b-y))
    poly(mid,a,peak,d)
    poly(lit,a,peak,ridge,(x-.32*w,b))
    poly(dark,peak,d,(x+.33*w,b),ridge)
    poly(mid,peak,(x+.21*w,b),ridge)
    poly(ice,peak,(x+.34*w,y+.34*(b-y)),(x+.06*w,y+.23*(b-y)),
         (x-.06*w,y+.36*(b-y)),(x-.14*w,y+.22*(b-y)),(x-.41*w,y+.41*(b-y)))


mountain(136,122,57,159,"A8D9DF","95CADA","82BBCD","E8F7F1")
mountain(212,100,72,160,"B8E1E5","98C9DC","7BAFC8","F3FBF7")
mountain(64,91,78,160,"93CFD8","73B2C7","5598B5","F0FBFD")
mountain(295,83,98,161,"8AC7D1","6BADBF","4F90A8","F4FAF3")
poly("66CACA",(0,153),(320,153),(320,220),(0,220))
poly("9FE5D9",(92,153),(234,153),(172,158),(208,162),(69,178))
for x,y,w in [(143,157,24),(127,163,36),(167,168,18),(157,177,49),(201,182,32)]:
    poly("D3F6E2",(x,y),(x+w,y),(x+w*.57,y+1))
poly("419F90",(0,109),(36,122),(60,143),(97,145),(135,158),(0,172))
poly("71BA96",(0,109),(36,122),(86,160),(0,161))
poly("358786",(320,117),(271,128),(246,149),(209,156),(320,165))
poly("68B698",(320,117),(271,128),(263,152),(320,164))
poly("F5DE9C",(0,132),(156,173),(0,192))
poly("80C677",(0,128),(78,145),(156,172),(0,182))
poly("539F69",(0,128),(78,145),(110,167),(50,180))
poly("FDE5A7",(320,147),(206,174),(320,194))
poly("72B571",(320,142),(206,173),(320,188))
poly("388771",(320,142),(267,156),(241,174),(320,188))


def pine(x,y,h):
    line("465C55",.07*h,(x,y),(x,y-.45*h))
    for f in [.17,.39,.58]:
        a=(x-.43*(.65-f/2)*h,y-f*h)
        b=(x+.43*(.65-f/2)*h,y-f*h)
        peak=(x,y-(f+.42)*h)
        poly("205F60",peak,b,(x,y-(f-.07)*h),a)
        poly("3A9470",a,peak,(x-.04*h,y-(f-.07)*h))
        poly("72B761",a,peak,(x-.09*h,y-(f-.015)*h))


for pos in [(46,151,23),(24,153,39),(62,156,22),(275,164,26),(291,164,41),(314,174,56)]:
    pine(*pos)
poly("277B76",(0,156),(92,175),(215,205),(320,163),(320,220),(0,220))
poly("6BAC56",(0,158),(98,175),(233,210),(320,168),(320,220),(0,220))
poly("C6DB6C",(0,161),(98,175),(203,206),(0,217))
poly("95C750",(0,181),(127,193),(199,207),(0,220))
poly("9DD460",(320,171),(250,203),(231,220),(320,220))
poly("F8DA84",(112,178),(149,188),(254,199),(289,220),(113,220),(194,201),(135,189))
poly("FFEAA1",(135,189),(194,201),(113,220),(167,220),(212,201))
for pos in [(80,178,23),(12,189,63),(299,206,62),(265,195,32),(322,211,91)]:
    pine(*pos)
for x,y,h in [(86,207,7),(65,214,11),(277,214,9),(96,202,5),(21,216,16)]:
    for dx in [-1,0,1]:
        poly("33845A",(x-3,y),(x+dx*h*.9,y-h+abs(dx)*3),(x+3,y))
    oval("FFF1BD",x,y-h,2,2)
    oval("FFA438",x,y-h,1,1)

# Reel spindle, two offset flanges, wound line, inset hub and handle.
oval("61944A",45,197,18,3)
line("173950",7,(38,178),(38,195))
line("4A7881",2,(36,179),(36,194))
for x,c in [(43,"15354B"),(41,"346170")]:
    oval(c,x,176,12,14)
for i in range(7):
    oval(["D58747","FFE3A0"][i%2],40-i,177,9,11)
for x,c,w,h in [(34,"123B51",12,14),(32,"24506A",12,14),(32,"F08C32",10,12),
                (31,"FFD056",9,10),(32,"FFEB88",7,8),(33,"244459",5,6),(32,"40788A",4,5)]:
    oval(c,x,178,w,h)
line("173950",3,(32,178),(26,185))
oval("173950",25,185,3,3)
oval("FFAC39",24,184,2,2)
save("Landscape")

canvas(52,42)
a,b,c,d,p=(26,1),(51,16),(26,41),(1,16),(26,21)
poly("9A2B49",a,b,c,d)
for col,pts in [
    ("FF8756",(a,d,p)), ("FD482F",(a,p,(9,14))),
    ("FFCA38",(a,b,p)), ("FFEE96",(a,p,(41,12))),
    ("FCAC25",(d,p,c)), ("FFDB5E",(d,(16,24),c)),
    ("CC2646",(b,c,p)), ("F64435",(b,c,(36,23))),
    ("A52048",(p,(33,21),c)), ("FFE898",(p,(22,20),c)),
    ("FFCA96",(a,(22,19),p))
]:
    poly(col,*pts)
line("672546",1.3,d,p,b)
line("FFF8C7",.9,d,(26,20),b)
line("8F2944",1.2,a,c)
line("FFF4BA",.8,(25,2),(25,40))
line("492940",1.5,a,b,c,d,a)
oval("602644",26,21,3.3,3.3)
oval("FFBD34",26,21,2.4,2.4)
oval("FFFFE4",25.5,20.4,1.6,1.6)
save("Sail")
