"""A single, original animated room-shot study, with synthesized ambience and steps."""
from __future__ import annotations

import argparse
import math
import tempfile
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageChops
from rig import curve, line

WIDTH, HEIGHT, FPS = 960, 540, 30
OUTPUT_WIDTH, OUTPUT_HEIGHT = 1280, 720
CYCLE = .9
DURATION = 6
SPEED = 70
SPRITE_SCALE = .7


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
    d = ImageDraw.Draw(im)
    d.polygon(pts, fill=color)
    # Outlines follow the garment sides, without straight black joint bars.
    d.line((pts[0], pts[1]), fill=outline, width=2)
    d.line((pts[2], pts[3]), fill=outline, width=2)


def foot_pose(t: float, offset: float) -> tuple[float, float]:
    """Stance cancels body translation; swing advances until next contact."""
    u = (t / CYCLE + offset) % 1.0
    stride = SPEED * (CYCLE / 2) / SPRITE_SCALE
    if u < .5:
        return stride * (.5 - 2*u), 0.0
    swing = 2*(u-.5)
    eased = swing*swing*(3-2*swing)
    return stride * (-.5 + eased), 21*math.sin(math.pi*swing)


def draw_hand(im: Image.Image, x: float, y: float, color: str) -> None:
    curve(im, [('M',x-8,y),('C',x-10,y+7,x-8,y+14,x-5,y+19),
               ('C',x-4,y+22,x-2,y+21,x-2,y+18),('L',x-2,y+22),
               ('C',x,y+24,x+2,y+22,x+2,y+20),('L',x+3,y+22),
               ('C',x+5,y+23,x+6,y+21,x+6,y+18),('L',x+8,y+17),
               ('C',x+10,y+12,x+9,y+7,x+7,y+1),('Z',)], color, '#352b29', 2)
    line(im, [('M',x-3,y+15),('L',x-2,y+19)], '#815f55', 1)
    line(im, [('M',x+2,y+15),('L',x+2,y+19)], '#815f55', 1)


def person(t: float) -> Image.Image:
    im = Image.new('RGBA', (240, 400))
    d = ImageDraw.Draw(im)
    phase = 2 * math.pi * t / CYCLE
    bob = 2.5 * math.cos(2 * phase)
    hip = (113, 235 + bob)
    # Back leg and arm are drawn behind the torso; legs have independent knees/feet.
    def leg(offset: float, back: bool) -> None:
        forward, lift = foot_pose(t, offset)
        foot_x = 111 + forward
        ankle = (foot_x, 365 - lift)
        knee = (111 + forward*.50 + lift*.32, 300 + bob - lift*.25)
        color = '#29333a' if back else '#3c4950'
        limb(im, hip, knee, 31, 27, color)
        limb(im, knee, ankle, 26, 19, color)
        # Shoe stays near the floor except during the swing phase.
        d.polygon([(ankle[0]-11,ankle[1]-5),(ankle[0]+9,ankle[1]-4),
                   (ankle[0]+23,ankle[1]+5),(ankle[0]+26,ankle[1]+12),
                   (ankle[0]-13,ankle[1]+12),(ankle[0]-13,ankle[1]+3)],
                  fill='#181b1d', outline='#0e1012', width=2)
        d.line([(ankle[0]-8,ankle[1]+8),(ankle[0]+23,ankle[1]+8)], fill='#4a4842', width=2)
    leg(.5, True)
    # Rear arm swings opposite to front leg.
    shoulder = (106, 151 + bob)
    swing = foot_pose(t, 0)[0] * .55
    elbow = (101-swing*.6, 195+bob)
    wrist = (101-swing, 231+bob)
    limb(im, shoulder, elbow, 24, 22, '#4b4640')
    limb(im, elbow, wrist, 22, 17, '#4b4640')
    draw_hand(im, wrist[0], wrist[1], '#9c786b')
    leg(0, False)
    # Neck and jacket with sewn lapels and restrained shading.
    curve(im, [('M',99,111+bob),('L',101,137+bob),('L',129,145+bob),('L',134,109+bob),('Z',)], '#ae8a75', '#27211f', 3)
    curve(im, [('M',99,132+bob),('C',76,138+bob,67,153+bob,70,182+bob),('L',76,235+bob),('C',99,246+bob,134,247+bob,151,236+bob),('L',150,179+bob),('C',148,154+bob,139,140+bob,127,137+bob),('Z',)], '#746653', '#252321', 4)
    curve(im, [('M',99,134+bob),('L',116,156+bob),('L',109,177+bob),('L',90,148+bob),('Z',)], '#85725c', '#3a322a', 2)
    curve(im, [('M',128,138+bob),('L',116,156+bob),('L',126,178+bob),('L',137,151+bob),('Z',)], '#85725c', '#3a322a', 2)
    line(im, [('M',117,159+bob),('L',121,233+bob)], '#342c28', 2)
    line(im, [('M',84,207+bob),('L',105,211+bob)], '#50483d', 2)
    line(im, [('M',76,184+bob),('C',82,188+bob,85,193+bob,87,199+bob)], '#51483d', 1.5)
    line(im, [('M',131,197+bob),('C',138,205+bob,138,213+bob,140,219+bob)], '#51483d', 1.5)
    line(im, [('M',87,226+bob),('C',96,229+bob,101,229+bob,108,229+bob)], '#94816b', 1.3)
    line(im, [('M',83,168+bob),('C',89,171+bob,92,178+bob,93,184+bob)], '#a3947e', 1.2)
    for yy in (184,202,220): d.ellipse((120,yy+bob,123,yy+3+bob), fill='#292522')
    # Separately scaled adult-proportioned profile, rather than a large icon head.
    body_im = im
    im = Image.new('RGBA', body_im.size)
    d = ImageDraw.Draw(im)
    curve(im, [('M',96,58+bob),('C',99,36+bob,129,28+bob,145,47+bob),('C',152,55+bob,151,68+bob,152,76+bob),('L',162,88+bob),('L',151,91+bob),('C',151,105+bob,143,118+bob,132,121+bob),('C',118,119+bob,103,110+bob,98,99+bob),('Z',)], '#b8947e', '#292322', 3)
    curve(im, [('M',98,62+bob),('C',94,83+bob,99,101+bob,113,111+bob),('C',119,115+bob,124,117+bob,130,117+bob),('C',116,104+bob,113,86+bob,116,57+bob),('Z',)], '#9e7c6e', None)
    curve(im, [('M',96,80+bob),('C',81,68+bob,87,41+bob,106,34+bob),('C',127,24+bob,147,34+bob,151,52+bob),('C',137,49+bob,126,51+bob,113,59+bob),('L',107,81+bob),('L',101,87+bob),('Z',)], '#29292a', '#151617', 3)
    for off in range(0, 34, 6):
        line(im, [('M',99+off,47+bob),('C',107+off,38+bob,120+off,36+bob,129+off*.4,39+bob)], '#514946', 1)
    d.ellipse((100,77+bob,112,93+bob), fill='#af8774', outline='#302522', width=2)
    line(im, [('M',135,74+bob),('C',140,71+bob,145,72+bob,148,75+bob)], '#352b2a', 2)
    blink = ((t + .35) % 3.3) < .11
    if blink:
        line(im, [('M',139,79+bob),('C',143,81+bob,147,80+bob,150,78+bob)], '#272122', 2)
    else:
        curve(im, [('M',138,78+bob),('C',142,74+bob,147,75+bob,150,78+bob),('C',147,81+bob,142,82+bob,138,78+bob),('Z',)], '#d7d1c5', '#302727', 1)
        d.ellipse((144,76+bob,147,80+bob),fill='#292b2c')
        d.point((145,76+bob),fill='#eee9df')
    line(im, [('M',141,84+bob),('L',145,91+bob)], '#8d6a5d', 1.3)
    line(im, [('M',143,100+bob),('C',147,101+bob,150,101+bob,153,99+bob)], '#654b44', 2)
    profile = im.crop((75,20,170,126)).resize((82,91), Image.Resampling.LANCZOS)
    im = body_im
    im.alpha_composite(profile, (85, 35))
    d = ImageDraw.Draw(im)
    # Front swinging sleeve and hand.
    shoulder2 = (89, 157 + bob)
    elbow2 = (90+swing*.55, 195+bob)
    wrist2 = (96+swing, 230+bob)
    limb(im, shoulder2, elbow2, 27, 23, '#82725d')
    limb(im, elbow2, wrist2, 23, 18, '#7d6e5b')
    draw_hand(im, wrist2[0], wrist2[1], '#ad897a')
    return im


def foreground() -> Image.Image:
    # Coded side table in the foreground. Its leg briefly occludes the walker.
    fg = Image.new('RGBA', (WIDTH, HEIGHT))
    curve(fg, [('M',472,468),('L',678,457),('L',720,470),('L',510,486),('Z',)], '#2b2726', '#101317', 4)
    curve(fg, [('M',482,480),('L',503,484),('L',500,540),('L',480,540),('Z',)], '#242527', '#111416', 3)
    curve(fg, [('M',672,473),('L',688,471),('L',691,540),('L',674,540),('Z',)], '#202124', '#111416', 3)
    line(fg, [('M',490,475),('L',672,464)], '#504843', 1.3)
    return fg


def frame(bg: Image.Image, t: float) -> Image.Image:
    out = bg.convert('RGBA').copy()
    center_x = 180 + SPEED * t
    ground = 480
    shadow = Image.new('RGBA', out.size)
    ImageDraw.Draw(shadow).ellipse((center_x-24, ground-8, center_x+72, ground+12), fill=(0,0,0,120))
    out.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(7)))
    sprite = person(t)
    # Cold fill and a restrained rim facing the moonlit left window.
    alpha = sprite.getchannel('A')
    blue = Image.new('RGBA', sprite.size, (32, 49, 75, 48))
    blue.putalpha(alpha.point(lambda a: a*48//255))
    sprite.alpha_composite(blue)
    left = ImageChops.subtract(alpha, ImageChops.offset(alpha, 3, 0)).filter(ImageFilter.GaussianBlur(1))
    light = Image.new('RGBA', sprite.size, (150, 182, 204, 0))
    light.putalpha(left.point(lambda a: a*70//255))
    sprite.alpha_composite(light)
    sprite = sprite.resize((168, 280), Image.Resampling.LANCZOS)
    out.alpha_composite(sprite, (int(center_x-78), ground-264))
    out.alpha_composite(foreground())
    # Sparse floating dust, procedurally drawn; no reused image sprites.
    overlay = Image.new('RGBA', out.size)
    d = ImageDraw.Draw(overlay)
    for i in range(14):
        x = (170 + i*57 + 7*math.sin(t*.25 + i)) % WIDTH
        y = (100 + i*33 - t*(2+i%3)) % HEIGHT
        d.ellipse((x,y,x+2,y+2), fill=(151,171,190,36))
    out.alpha_composite(overlay.filter(ImageFilter.GaussianBlur(.8)))
    # One very slow push-in, not a claim of 3D/parallax.
    zoom = 1 + .025*t/DURATION
    w, h = round(WIDTH/zoom), round(HEIGHT/zoom)
    left_crop, top_crop = (WIDTH-w)//2, (HEIGHT-h)//2
    return out.crop((left_crop,top_crop,left_crop+w,top_crop+h)).convert('RGB').resize((OUTPUT_WIDTH,OUTPUT_HEIGHT), Image.Resampling.LANCZOS)


def sound(path: Path, duration: float = DURATION, sample_rate: int = 44100) -> list[float]:
    rng = np.random.default_rng(24)
    count = int(duration * sample_rate)
    t = np.arange(count) / sample_rate
    # Slowly moving synthetic wind noise and a quiet, low tension tone.
    bands = rng.normal(size=int(duration*90)+4)
    wind = np.interp(t*90, np.arange(len(bands)), bands)
    slow = rng.normal(size=int(duration*8)+4)
    wind += .5*np.interp(t*8, np.arange(len(slow)), slow)
    wind *= (.012 + .008*(1+np.sin(2*np.pi*.15*t)))
    drone = .009*np.sin(2*np.pi*48*t) + .005*np.sin(2*np.pi*51*t)
    fade = np.minimum(1, t/.25)*np.minimum(1, (duration-t)/.25)
    left = (wind+drone)*fade
    right = (np.roll(wind, 310)+drone)*fade
    times = []
    for index in range(1, int(duration / (CYCLE/2)) + 1):
        step_t = index * CYCLE / 2
        if step_t >= duration: break
        times.append(step_t)
        start = round(step_t * sample_rate)
        n = min(int(.2*sample_rate), count-start)
        st = np.arange(n) / sample_rate
        attack = np.minimum(st/.006, 1)
        tone = 68 + (index % 3)*5
        heel = np.sin(2*np.pi*(tone*st - 35*st*st))*np.exp(-st*32)*attack
        grain = rng.normal(size=n)
        scuff = grain*np.exp(-st*38)*attack
        second = np.maximum(0, st-.037)
        toe = np.sin(2*np.pi*118*second)*np.exp(-second*43)*(st>=.037)
        step = (.19*heel + .035*scuff + .045*toe) * (0.85+0.1*(index%3))
        pan = min(.8, max(.2, (180 + SPEED*step_t)/WIDTH))
        left[start:start+n] += step*math.sqrt(1-pan)
        right[start:start+n] += step*math.sqrt(pan)
    stereo = np.column_stack((left,right))
    pcm = np.int16(np.clip(stereo, -.95, .95) * 32767)
    with wave.open(str(path), 'wb') as wav:
        wav.setnchannels(2); wav.setsampwidth(2); wav.setframerate(sample_rate)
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
        writer = imageio_ffmpeg.write_frames(str(output), (OUTPUT_WIDTH, OUTPUT_HEIGHT), fps=FPS,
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
    p.add_argument('--background', type=Path, default=Path(__file__).parent/'assets/room_empty_v2.png')
    args = p.parse_args(); render(args.output, args.background)
    print(f'Created room walking test: {args.output}')


if __name__ == '__main__': main()
