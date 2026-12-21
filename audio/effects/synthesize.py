"""Original procedural Foley. No samples, instruments, pitches or external dependencies.
Run from the root using python3 -B audio/effects/synthesize.py. Review hashes separately.
"""
import math
import random
import struct
import wave
from pathlib import Path

HERE = Path(__file__).parent
rooms = {
    # Low/high edges of the noise band, roughness, contact stiffness
    "kite": (105, 690, 0.20, 1.4),
    "boutique": (510, 3250, 0.54, 2.8),
    "tower": (110, 1250, 0.85, 1.0),
    "snake": (240, 2090, 0.48, 1.8),
    "main": (125, 1340, 0.38, 0.74),
    "mistakes": (870, 4150, 0.80, 1.9),
    "skill": (740, 3300, 0.95, 2.4),
}
durations = {
    "kite": dict(start=710, move=675, slide=810, special=385, gain=415, miss=620, win=1230, loss=1120),
    "tower": dict(start=410, gain=265, miss=305, move=415, special=685, slide=215, win=985, loss=1300),
    "snake": dict(start=205, move=115, gain=245, special=530, slide=665, miss=285, win=835),
    "boutique": dict(start=515, move=365, slide=465, special=215, gain=525, miss=370, win=955),
}
for game in ("main", "mistakes", "skill"):
    durations[game] = dict(gain=255, move=320, special=510, win=935, loss=625)


class Sound:
    def __init__(self, room, action, ms):
        self.rate = 16000 if ms < 745 else 11025 if ms < 1080 else 8000
        self.buf = [0.] * (ms * self.rate // 1000)
        self.r = random.Random(room + action)
        self.lo, self.hi, self.grain, self.hard = rooms[room]

    def rub(self, at, length, amp, low=None, high=None, rough=None, sweep=0):
        """Moving surface: filtered air plus irregular friction grains."""
        low, high = low or self.lo, high or self.hi
        rough = self.grain if rough is None else rough
        x = y = a = b = 0.
        start, size = int(at * self.rate), max(1, int(length * self.rate))
        for i in range(min(size, len(self.buf) - start)):
            u = i / size
            if i % 53 == 0:
                a, b = b, self.r.random() ** 2
            n = self.r.uniform(-1, 1)
            speed = (1 + sweep*u) * math.tau / self.rate
            x += (n - x) * (1 - math.exp(-low*speed))
            y += (n - y) * (1 - math.exp(-high*speed))
            texture = 1 - rough + 3*rough*(a + (b-a)*(i % 53)/53)
            self.buf[start+i] += amp * texture * (y-x) * (4*u*(1-u))**1.5

    def hit(self, at, force=1, hardness=1):
        """A contact transient excites several damped, inharmonic material modes."""
        h = hardness * self.hard
        self.rub(at, .022, force*.85, 260, 3600, .16)
        for freq, decay, gain in [(129, 27, .7), (331, 41, .32), (716, 59, .28), (1487, 85, .17)]:
            angle = math.tau * freq * h * self.r.uniform(.92, 1.08) / self.rate
            start = int(at * self.rate)
            for i in range(min(self.rate//5, len(self.buf)-start)):
                t = i/self.rate
                self.buf[start+i] += force*gain*math.sin(angle*i)*math.exp(-t*decay)*min(1, t*900)

    def strain(self, at, span, force):
        # Stick/slip of loaded wood. Random spacing shortens as the load settles.
        t = 0.
        while t < span:
            u = t/span
            self.rub(at+t, self.r.uniform(.012, .044), force*(1-u*.6), 145+u*200, 980, .44)
            t += self.r.uniform(.008, .053)*(1.1-.6*u)

    def save(self, stem, target):
        edge = self.rate*.012
        buf = [x*min(1, i/edge, (len(self.buf)-1-i)/edge) for i,x in enumerate(self.buf)]
        scale = min(target / math.sqrt(sum(x*x for x in buf)/len(buf)), .50/max(map(abs,buf)))
        out = [round(32767*x*scale) for x in buf]
        assert out[0] == out[-1] == 0 and max(out)>150
        with wave.open(str(HERE/(stem+".wav")), "wb") as w:
            w.setparams((1,2,self.rate,len(out),"NONE","PCM"))
            w.writeframes(struct.pack("<%dh" % len(out),*out))


def design(room, event, ms):
    s = Sound(room,event,ms)
    hit, rub, strain, d = s.hit, s.rub, s.strain, ms/1000
    if event.startswith("idle"):
        k = int(event[-1])
        rub(0,d,.55, sweep=.2+k*.35)
        if room == "tower":
            strain(.19, .29+.18*k, .36+.22*k)
        elif room == "kite":
            rub(.23,d*.68,.48, 390, 1590, .63, -.51)
        else:
            rub(.18,d*.58,.35,rough=.84,sweep=-.5)
            if room in ("skill","mistakes","boutique"):
                rub(.48,.13,.24)
        return s.save(room+"_"+event, .021+.006*k)

    if room == "kite":
        rub(0,d,.68,sweep=-.68 if event in ("loss","miss") else .82)
        if event in ("move","special"):
            strain(.025,d*.56,.62)
            hit(.06,.36,1.8)
        elif event=="slide":
            rub(.05,.46,.54,480,2390,.73,-.65)
        elif event in ("miss","loss"):
            for t in (.03,.135,.29):
                rub(t,.115,.96,235,2200,.7,-.65)
            if event=="loss": hit(.79,.48,.63)
        else:
            rub(.12,d*.65,.34,680,2620,.48,.25)
            if event=="gain": hit(.08,.31)
            if event=="win": rub(.58,.47,.59,200,1700,.45)
    elif room=="tower":
        if event=="slide": rub(0,d,1,145,1920,.77,-.44)
        elif event=="loss":
            strain(.01,.32,.5)
            for i in range(19):
                t = .19 + s.r.random()**1.65*.92
                hit(t, (1.3-t)*.65, s.r.uniform(.6,1.8))
            rub(.26,.92,.4)
        else:
            hit(.024,1,.65 if event=="miss" else 1.44 if event=="gain" else .93)
            if event in ("move","start","special","win"): hit(.105,.32,1.55)
            if event=="special": strain(.11,.48,.95)
            if event=="win": rub(.11,.78,.62,360,2350,.33)
            if event=="miss": rub(.05,.21,.53,sweep=-.71)
    elif room=="snake":
        if event=="slide":
            rub(0,d,1,570,3270,.4,-.79)
            hit(.52,.44,.74)
        elif event=="special":
            rub(.015,.39,.45)
            for t in (.025,.119,.258,.41): hit(t,.62)
        else:
            hit(.013,1,{"miss":.54,"start":.82,"move":1.25}.get(event,1))
            if event=="win": rub(.075,.64,.65,425,2800,.69)
            if event=="gain": hit(.077,.39,1.27)
            if event=="miss": rub(.041,.21,.6,160,745)
    elif room=="boutique":
        if event in ("slide","gain"):
            rub(.02,.36,.78,148,1045,.51,.59)
            hit(.34,.28,.42)
            if event=="gain": rub(.24,.27,.54)
        elif event=="special":
            hit(.012,.4)
            hit(.063,.21,.62)
        else:
            rub(0,d,.75,sweep=-.62 if event=="miss" else .38)
            rub(.067,d*.53,.32,250,1780,.74)
            if event=="start": rub(.31,.14,.67,1200,3800)
            if event=="win":
                rub(.37,.45,.85,720,3300,.47,-.58)
                hit(.79,.26,1.16)
    elif room=="main":
        # Stone step, gravel skid, gate latch and broad air through an arch.
        hit(.023,.8,1.31 if event=="move" else 1)
        rub(.045,d*.64,.75,sweep=-.7 if event=="loss" else .6)
        if event=="loss":
            for _ in range(14): hit(s.r.uniform(.09,.48),.12,s.r.uniform(1,3))
        if event in ("special","win"):
            hit(.146,.29,.88)
            rub(.09,d*.85,.48,170,920,.18,.72)
            if event=="win":
                strain(.20,.41,.42)
                hit(.67,.68)
    elif room=="mistakes":
        rub(0,d*.74,.71,sweep=-.65 if event=="loss" else .43)
        if event=="loss": rub(.13,.46,.63,190,1540,.4,-.63)
        else:
            hit(d*.59,.49 if event=="gain" else .96,.56)
            if event=="move": rub(.11,.175,.42,460,2030)
            if event=="win":
                rub(.51,.28,.52)
                hit(.74,1,.43)
    else:
        rub(0,d*.77,.65,sweep=.61)
        hit(d*.61,.42,.76)
        if event in ("special","move"): rub(.1,d*.44,.65,420,1790)
        if event=="loss": rub(.06,.49,1,170,1410,.52,-.65)
        if event=="win": hit(.72,.93,.49)
    s.save(room+"_"+event,.081 if event in ("loss","win") else .072)


if __name__=="__main__":
    for room,events in durations.items():
        for k in range(3): design(room,"idle"+str(k),950+k*230)
        for event,ms in events.items(): design(room,event,ms)
