"""A single, original animated room-shot study, with synthesized ambience and steps."""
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

WIDTH, HEIGHT, FPS = 960, 540, 30
CYCLE = .9
DURATION = 6


def limb(im: Image.Image, a: tuple[float, float], b: tuple[float, float], width_a: float,
         width_b: float, color: str, outline: str = '#151a1d') -> None:
    """Tapered, jointed clothing segment."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = max(1, math.hypot(dx, dy))
    nx, ny = -dy / length, dx / length
    pts = [(a[0]+nx*width_a/2, a[1]+ny*width_a/2),
           (b[0]+nx*width_b/2, b[1]+ny*width_b/2),
           (b[0]-nx*width_b/2, b[1]-ny*width_b/2),
           (a[0]-nx*width_a/2, a[1]-ny*width_a/2)]
    ImageDraw.Draw(im).polygon(pts, fill=color, outline=outline, width=3)


def person(t: float) -> Image.Image:
    im = Image.new('RGBA', (240, 400))
    d = ImageDraw.Draw(im)
    phase = 2 * math.pi * t / CYCLE
    bob = 2.5 * math.cos(2 * phase)
    hip = (113, 235 + bob)
    # Back leg and arm are drawn behind the torso; legs have independent knees/feet.
    def leg(p: float, back: bool) -> None:
        forward = 33 * math.cos(p)
        lift = 22 * max(0, math.sin(p))
        foot_x = 111 + forward
        ankle = (foot_x, 365 - lift)
        knee = (111 + forward*.52 + max(0, math.sin(p))*8, 300 + bob - lift*.25)
        color = '#29333a' if back else '#3c4950'
        limb(im, hip, knee, 31, 27, color)
        limb(im, knee, ankle, 26, 19, color)
        # Shoe stays near the floor except during the swing phase.
        d.polygon([(ankle[0]-11,ankle[1]-5),(ankle[0]+9,ankle[1]-4),
                   (ankle[0]+23,ankle[1]+5),(ankle[0]+26,ankle[1]+12),
                   (ankle[0]-13,ankle[1]+12),(ankle[0]-13,ankle[1]+3)],
                  fill='#181b1d', outline='#0e1012', width=2)
        d.line([(ankle[0]-8,ankle[1]+8),(ankle[0]+23,ankle[1]+8)], fill='#4a4842', width=2)
    leg(phase + math.pi, True)
    # Rear arm swings opposite to front leg.
    shoulder = (106, 151 + bob)
    swing = math.cos(phase) * 18
    elbow = (101-swing*.6, 195+bob)
    wrist = (101-swing, 231+bob)
    limb(im, shoulder, elbow, 24, 22, '#4b4640')
    limb(im, elbow, wrist, 22, 17, '#4b4640')
    d.ellipse((wrist[0]-8,wrist[1]-2,wrist[0]+8,wrist[1]+16), fill='#a9816f', outline='#292221', width=2)
    leg(phase, False)
    # Neck and jacket with sewn lapels and restrained shading.
    curve(im, [('M',99,111+bob),('L',101,137+bob),('L',129,145+bob),('L',134,109+bob),('Z',)], '#ae8a75', '#27211f', 3)
    curve(im, [('M',99,132+bob),('C',76,138+bob,67,153+bob,70,182+bob),('L',76,235+bob),('C',99,246+bob,134,247+bob,151,236+bob),('L',150,179+bob),('C',148,154+bob,139,140+bob,127,137+bob),('Z',)], '#746653', '#252321', 4)
    curve(im, [('M',99,134+bob),('L',116,156+bob),('L',109,177+bob),('L',90,148+bob),('Z',)], '#85725c', '#3a322a', 2)
    curve(im, [('M',128,138+bob),('L',116,156+bob),('L',126,178+bob),('L',137,151+bob),('Z',)], '#85725c', '#3a322a', 2)
    line(im, [('M',117,159+bob),('L',121,233+bob)], '#342c28', 2)
    line(im, [('M',84,207+bob),('L',105,211+bob)], '#50483d', 2)
    for yy in (184,202,220): d.ellipse((120,yy+bob,123,yy+3+bob), fill='#292522')
    # Original profile face and hair; no borrowed character assets.
    curve(im, [('M',96,58+bob),('C',99,36+bob,129,28+bob,145,47+bob),('C',152,55+bob,151,68+bob,152,76+bob),('L',162,88+bob),('L',151,91+bob),('C',151,105+bob,143,118+bob,132,121+bob),('C',118,119+bob,103,110+bob,98,99+bob),('Z',)], '#b8947e', '#292322', 3)
    curve(im, [('M',96,80+bob),('C',81,68+bob,87,41+bob,106,34+bob),('C',127,24+bob,147,34+bob,151,52+bob),('C',137,49+bob,126,51+bob,113,59+bob),('L',107,81+bob),('L',101,87+bob),('Z',)], '#29292a', '#151617', 3)
    d.ellipse((100,77+bob,112,93+bob), fill='#af8774', outline='#302522', width=2)
    line(im, [('M',135,74+bob),('C',140,71+bob,145,72+bob,148,75+bob)], '#352b2a', 2)
    d.ellipse((141,76+bob,144,79+bob), fill='#1b1d1e')
    line(im, [('M',143,100+bob),('C',147,101+bob,150,101+bob,153,99+bob)], '#654b44', 2)
    # Front swinging sleeve and hand.
    shoulder2 = (89, 157 + bob)
    elbow2 = (90+swing*.55, 195+bob)
    wrist2 = (96+swing, 230+bob)
    limb(im, shoulder2, elbow2, 27, 23, '#82725d')
    limb(im, elbow2, wrist2, 23, 18, '#7d6e5b')
    d.ellipse((wrist2[0]-8,wrist2[1]-3,wrist2[0]+9,wrist2[1]+16),fill='#b08a73',outline='#2c2522',width=2)
    return im


def frame(bg: Image.Image, t: float) -> Image.Image:
    out = bg.convert('RGBA').copy()
    # Person's feet move across the floor, with a soft contact shadow beneath.
    center_x = 180 + 70 * t
    ground = 428
    shadow = Image.new('RGBA', out.size)
    ImageDraw.Draw(shadow).ellipse((center_x-42, ground-7, center_x+43, ground+9), fill=(0,0,0,105))
    out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(8)))
    sprite = person(t).resize((144, 240), Image.Resampling.LANCZOS)
    out.alpha_composite(sprite, (int(center_x-67), ground-229))
    return out.convert('RGB')


def sound(path: Path, duration: float = DURATION, sample_rate: int = 44100) -> list[float]:
    rng = np.random.default_rng(24)
    count = int(duration * sample_rate)
    t = np.arange(count) / sample_rate
    # Two slowly varying noise bands create a low, muted wind-like room ambience.
    small = rng.normal(size=int(duration*90)+3)
    wind = np.interp(t*90, np.arange(len(small)), small)
    slow = rng.normal(size=int(duration*8)+3)
    wind += .5*np.interp(t*8, np.arange(len(slow)), slow)
    wind *= (.015 + .008*(1+np.sin(2*np.pi*.15*t)))
    times = []
    for index in range(1, int(duration / (CYCLE/2)) + 1):
        step_t = index * CYCLE / 2
        if step_t >= duration: break
        times.append(step_t)
        start = round(step_t * sample_rate)
        n = min(int(.16*sample_rate), count-start)
        st = np.arange(n) / sample_rate
        # A short wooden heel thump and a small scuff, generated locally.
        attack = np.minimum(st/.006, 1)
        thump = np.sin(2*np.pi*(76*st - 40*st*st))*np.exp(-st*35)*attack
        scuff = rng.normal(size=n)*np.exp(-st*45)*attack
        wind[start:start+n] += .25*thump + .045*scuff
    pcm = np.int16(np.clip(wind, -.95, .95) * 32767)
    with wave.open(str(path), 'wb') as wav:
        wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(sample_rate)
        wav.writeframes(pcm.tobytes())
    return times


def render(output: Path, background: Path) -> None:
    if output.exists(): raise FileExistsError(f'Refusing to overwrite {output}')
    if output.suffix.lower() != '.mp4': raise ValueError('Output must be .mp4')
    bg = ImageOps.fit(Image.open(background).convert('RGB'), (WIDTH, HEIGHT), method=Image.Resampling.LANCZOS)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        audio = Path(temp)/'ambient.wav'
        sound(audio)
        writer = imageio_ffmpeg.write_frames(str(output), (WIDTH, HEIGHT), fps=FPS,
            codec='libx264', macro_block_size=1, audio_path=str(audio), audio_codec='aac',
            output_params=['-movflags', '+faststart', '-shortest'])
        try:
            writer.send(None)
            for i in range(DURATION * FPS):
                writer.send(frame(bg, i/FPS).tobytes())
        finally: writer.close()


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('output', type=Path)
    p.add_argument('--background', type=Path, default=Path(__file__).parent/'assets/room_background.png')
    args = p.parse_args(); render(args.output, args.background)
    print(f'Created room walking test: {args.output}')


if __name__ == '__main__': main()
