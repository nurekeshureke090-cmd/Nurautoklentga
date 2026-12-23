"""An original 16:9 room-scene study: door, two-height creature, reaction and SFX."""
from __future__ import annotations
import argparse
import math
import tempfile
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps
from rig import curve, line
from reaction_person import person
from room_walk_v2 import CYCLE, SPEED, SPRITE_SCALE

W, H, FPS, SECONDS = 960, 540, 30, 10
OUT_W, OUT_H = 1280, 720
GROUND = 440
# The person's artwork from hair to shoe is approximately 342 units high at .5 scale.
HUMAN_VISIBLE_HEIGHT = 171
CREATURE_VISIBLE_HEIGHT = 2 * HUMAN_VISIBLE_HEIGHT
DOOR_LEFT, DOOR_RIGHT, DOOR_TOP = 700, 850, 88
JUMP = 7.35
# Back wall/floor junction on the supplied background, in 960x540 coordinates.
WALL_BASE_Y = 380
WALL_SCALE = .73
WALL_DOOR_X = 700


def ease(t: float, start: float, end: float) -> float:
    x = max(0., min(1., (t-start)/(end-start)))
    return x*x*(3-2*x)


def progress(t: float) -> dict[str, float]:
    return {'reach': ease(t, 4.85, 5.55)*(1-ease(t, 6.05, 6.5)),
            'door': ease(t, 5.8, 7.05),
            'fear': ease(t, JUMP, JUMP+.22),
            'reveal': ease(t, JUMP, JUMP+.2)}


def human_x(t: float) -> float:
    # v2's stance speed adjusted for the new .5 sprite scale.
    pace = SPEED * .5 / SPRITE_SCALE
    return 455 + pace*min(t, 4.95) - 70*ease(t, JUMP, JUMP+.35)


def door_left(t: float) -> float:
    return DOOR_LEFT + 117*progress(t)['door']


def doorway() -> Image.Image:
    im = Image.new('RGBA', (W,H))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((DOOR_LEFT-9,DOOR_TOP-9,DOOR_RIGHT+9,GROUND+4), radius=3, fill='#15171a',outline='#343536',width=4)
    d.rectangle((DOOR_LEFT,DOOR_TOP,DOOR_RIGHT,GROUND),fill='#090c11',outline='#08090c',width=3)
    # A very faint view into darkness rather than a solid pictogram.
    d.polygon([(DOOR_LEFT+4,GROUND-24),(DOOR_RIGHT-4,GROUND-16),(DOOR_RIGHT-4,GROUND),(DOOR_LEFT+4,GROUND)],fill='#1b2025')
    return im


def door_panel(t: float) -> Image.Image:
    im=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(im)
    x = door_left(t); right = DOOR_RIGHT
    y = DOOR_TOP; bottom = GROUND
    # A hinged panel compresses toward its right hinge as it opens.
    d.polygon([(x,y+3),(right,y),(right,bottom),(x,bottom-3)], fill='#403832',outline='#111316',width=4)
    def panel(l: float, top: int, r: float, bottom_y: int) -> None:
        a=x+(right-x)*l; b=x+(right-x)*r
        d.polygon([(a,top),(b,top-2),(b,bottom_y+1),(a,bottom_y)],fill='#332f2c',outline='#60534a',width=2)
    panel(.10, y+28,.44,y+133); panel(.54,y+28,.89,y+133)
    panel(.10, y+157,.44,y+302); panel(.54,y+157,.89,y+302)
    knob_x=x+(right-x)*.12
    d.ellipse((knob_x-3,333,knob_x+3,339),fill='#c5ad83',outline='#332d24',width=1)
    return im


def creature(t: float) -> Image.Image:
    # Drawn in code, from top to soles exactly 342 px at its reference scale.
    im=Image.new('RGBA',(220,CREATURE_VISIBLE_HEIGHT)); d=ImageDraw.Draw(im)
    twitch = 2*math.sin(t*5)
    curve(im,[('M',79,154),('C',56,180,48,237,53,298),('L',41,341),('L',75,341),('L',92,255),('L',107,204),('L',116,254),('L',128,341),('L',161,341),('L',151,289),('C',157,225,148,177,133,151),('Z',)],'#252c32','#12171a',4)
    curve(im,[('M',83,91),('C',66,98,51,114,45,145),('L',57,212),('C',80,228,123,229,148,211),('L',158,143),('C',153,111,135,98,126,92),('Z',)],'#354047','#10181d',4)
    curve(im,[('M',54,117),('C',42,129,35,155,31,180),('L',14,239+twitch),('L',29,246+twitch),('L',47,197),('L',73,163),('Z',)],'#39454a','#10171b',3)
    curve(im,[('M',147,117),('C',161,129,171,153,177,181),('L',201,239-twitch),('L',187,246-twitch),('L',164,196),('L',137,162),('Z',)],'#39454a','#10171b',3)
    # Clawed fingers, not pasted images.
    for x,y in [(15,235+twitch),(188,235-twitch)]:
        for i in range(4):
            line(im,[('M',x+i*4,y),('L',x+i*4-3,y+22),('L',x+i*4-5,y+24)],'#8a9c98',2)
    curve(im,[('M',91,83),('L',89,103),('C',100,111,120,110,129,102),('L',126,80),('Z',)],'#687c79','#182326',3)
    curve(im,[('M',74,28),('C',78,7,90,0,108,0),('C',131,1,141,20,142,47),('C',143,76,129,100,108,108),('C',87,102,74,79,73,51),('Z',)],'#667a77','#162224',4)
    curve(im,[('M',76,25),('C',84,10,98,5,107,8),('C',93,24,88,58,96,97),('C',79,83,74,58,76,25),('Z',)],'#435b59',None)
    for x in (91,121):
        d.ellipse((x-9,35,x+8,53),fill='#182421',outline='#425955',width=1)
        d.ellipse((x-2,41,x+1,45),fill='#d7d4ae')
        line(im,[('M',x-4,56),('L',x-2,65)],'#4b625e',1)
    curve(im,[('M',95,72),('C',102,68,117,69,124,73),('C',127,93,121,102,109,103),('C',100,101,94,91,95,72),('Z',)],'#101918','#263832',2)
    for x in range(99,122,5): line(im,[('M',x,73),('L',x+2,78)],'#c2c8b1',1)
    line(im,[('M',84,22),('C',93,11,100,8,107,8)],'#91a19a',1)
    line(im,[('M',129,21),('C',134,36,136,54,132,65)],'#354c4a',2)
    line(im,[('M',76,142),('C',91,135,126,134,141,142)],'#52615d',2)
    return im


def frame(bg: Image.Image,t: float) -> Image.Image:
    state=progress(t); out=Image.new('RGBA', (W,H)); out.alpha_composite(doorway())
    # Panel opens first; the creature is a new foreground figure, twice the person's visible height.
    out.alpha_composite(door_panel(t))
    if state['reveal'] > 0:
        c=creature(t); alpha=c.getchannel('A').point(lambda v: int(v*state['reveal'])); c.putalpha(alpha)
        x = int(777-20*ease(t,JUMP,JUMP+.45))
        shadow=Image.new('RGBA',(W,H)); ImageDraw.Draw(shadow).ellipse((x-65,GROUND-7,x+70,GROUND+15),fill=(0,0,0,120))
        out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8)))
        out.alpha_composite(c,(x-110,GROUND-CREATURE_VISIBLE_HEIGHT))
    x=human_x(t)
    tremble = state['fear'] * max(0,1-(t-JUMP)/2.5)
    dx=math.sin(t*38)*1.7*tremble; dy=math.sin(t*31)*.8*tremble
    shadow=Image.new('RGBA',(W,H)); ImageDraw.Draw(shadow).ellipse((x-25,GROUND-5,x+28,GROUND+7),fill=(0,0,0,115))
    out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(6)))
    p=person(t,state['reach'],state['fear']).resize((120,200),Image.Resampling.LANCZOS)
    out.alpha_composite(p,(round(x-56+dx),round(GROUND-188.5+dy)))
    # Door, figures and their contact shadows share the same wall-plane transform.
    # Thus the door threshold sits at the visible wall/floor seam instead of floating
    # in the foreground. The common scale preserves the 2:1 height ratio and reach.
    aligned = out.resize((round(W*WALL_SCALE), round(H*WALL_SCALE)), Image.Resampling.LANCZOS)
    out = bg.convert('RGBA').copy()
    offset_x = round(WALL_DOOR_X - DOOR_LEFT*WALL_SCALE)
    offset_y = round(WALL_BASE_Y - GROUND*WALL_SCALE)
    out.alpha_composite(aligned, (offset_x, offset_y))
    # A short non-destructive impact flash and controlled decaying camera shake.
    if JUMP <= t < JUMP+.12:
        flash=Image.new('RGBA',(W,H),(176,187,184,int(43*(1-(t-JUMP)/.12))))
        out.alpha_composite(flash)
    shake = max(0,1-(t-JUMP)/.65) if t >= JUMP else 0
    zoom=1+.018*shake+.10*ease(t,JUMP+.15,JUMP+1.1)
    cw,ch=round(W/zoom),round(H/zoom)
    focus_x = 480 + 180*ease(t,JUMP+.15,JUMP+1.1)
    left=max(0,min(W-cw,round(focus_x-cw/2+shake*7*math.sin(t*47))))
    top=max(0,min(H-ch,round((H-ch)/2+shake*5*math.cos(t*53))))
    return out.crop((left,top,left+cw,top+ch)).convert('RGB').resize((OUT_W,OUT_H),Image.Resampling.LANCZOS)


def scream_effect(rate: int, rng: np.random.Generator) -> np.ndarray:
    """Subtle synthetic scream-like effect, no human recording."""
    st=np.arange(int(rate*.7))/rate
    pitch=540 + 180*np.sin(np.pi*np.minimum(1,st/.7)) + 22*np.sin(2*np.pi*6*st)
    phase=2*np.pi*np.cumsum(pitch)/rate
    envelope=np.minimum(1,st/.045)*np.minimum(1,(.7-st)/.2)
    return (.055*np.sin(phase)+.023*np.sin(2*phase)+.012*np.sin(3*phase)
            +.008*rng.normal(size=len(st)))*envelope


def audio(path: Path, rate: int = 44100) -> None:
    rng=np.random.default_rng(444); total=SECONDS*rate; t=np.arange(total)/rate
    noise=rng.normal(size=SECONDS*90+4)
    wind=np.interp(t*90,np.arange(len(noise)),noise)*(.022+.009*np.sin(t*.8))
    tone=.009*np.sin(2*np.pi*48*t)+.006*np.sin(2*np.pi*51*t)
    left=wind+tone; right=np.roll(wind,300)+tone
    def add(at: float, samples: np.ndarray, pan: float = .5) -> None:
        start=round(at*rate); n=min(len(samples),total-start)
        if n>0:
            left[start:start+n] += samples[:n]*math.sqrt(1-pan)
            right[start:start+n] += samples[:n]*math.sqrt(pan)
    for index in range(1,12):
        at=index*CYCLE/2
        if at>=4.95: break
        st=np.arange(int(rate*.14))/rate
        env=np.exp(-st*35)*np.minimum(1,st/.005)
        step=(.2*np.sin(2*np.pi*(74*st-30*st*st))+.035*rng.normal(size=len(st)))*env
        add(at,step,.38+index*.015)
    # Synthetic creaking door during the opening.
    st=np.arange(int(rate*1.2))/rate
    creak=(.018*np.sin(2*np.pi*(250*st+65*st*st))+.012*np.sin(2*np.pi*(347*st-30*st*st)))
    creak*=np.sin(np.pi*np.minimum(1,st/1.2))**2
    add(5.85,creak,.8)
    # Sharp airy whoosh and low impact at the reveal, no external audio files.
    st=np.arange(int(rate*.65))/rate
    attack=np.minimum(1,st/.025); env=attack*np.exp(-st*7)
    whoosh=.12*rng.normal(size=len(st))*env
    hit=.35*np.sin(2*np.pi*(69*st-35*st*st))*np.exp(-st*13)*attack
    add(JUMP,whoosh+hit,.65)
    # Generated scream-like tone, not a human voice recording.
    add(JUMP+.12,scream_effect(rate, rng),.45)
    for at in (7.9,8.17,8.8,9.07):
        st=np.arange(int(rate*.16))/rate
        beat=.12*np.sin(2*np.pi*58*st)*np.exp(-st*27)*np.minimum(1,st/.005)
        add(at,beat,.5)
    fade=np.minimum(1,t/.2)*np.minimum(1,(SECONDS-t)/.2)
    pcm=np.int16(np.clip(np.column_stack((left*fade,right*fade)),-.92,.92)*32767)
    with wave.open(str(path),'wb') as wav:
        wav.setnchannels(2); wav.setsampwidth(2); wav.setframerate(rate); wav.writeframes(pcm.tobytes())


def render(output: Path, background: Path) -> None:
    if output.exists(): raise FileExistsError(f'Refusing to overwrite {output}')
    if output.suffix.lower()!='.mp4': raise ValueError('Output must be .mp4')
    bg=ImageOps.fit(Image.open(background).convert('RGB'),(W,H),method=Image.Resampling.LANCZOS)
    output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        wav=Path(temp)/'audio.wav'; audio(wav)
        writer=imageio_ffmpeg.write_frames(str(output),(OUT_W,OUT_H),fps=FPS,codec='libx264',macro_block_size=1,audio_path=str(wav),audio_codec='aac',output_params=['-movflags','+faststart','-shortest'])
        try:
            writer.send(None)
            for i in range(SECONDS*FPS): writer.send(frame(bg,i/FPS).tobytes())
        finally: writer.close()


def main() -> None:
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('output',type=Path)
    p.add_argument('--background',type=Path,default=Path(__file__).parent/'assets/room_no_door.png')
    args=p.parse_args(); render(args.output,args.background); print(f'Created: {args.output}')
if __name__=='__main__': main()
