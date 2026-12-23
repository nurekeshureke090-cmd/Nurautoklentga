"""Experimental original 2D character, drawn in code. No reference images are copied.

This is an isolated portrait-rig study, not a finished story renderer or a claim
of matching the supplied references. Coordinates use a 720 x 1280 portrait stage.
"""
from __future__ import annotations

import math
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import aggdraw

W, H = 720, 1280


def curve(image: Image.Image, commands: list[tuple], fill: str, stroke: str | None = '#21191c', width: float = 3) -> None:
    path = aggdraw.Path()
    for op in commands:
        if op[0] == 'M': path.moveto(*op[1:])
        elif op[0] == 'L': path.lineto(*op[1:])
        elif op[0] == 'C': path.curveto(*op[1:])
        elif op[0] == 'Q': raise ValueError('Use cubic curves')
        elif op[0] == 'Z': path.close()
    context = aggdraw.Draw(image)
    context.path(path, aggdraw.Brush(fill), aggdraw.Pen(stroke, width) if stroke else None)
    context.flush()


def line(image: Image.Image, commands: list[tuple], color: str, width: float) -> None:
    p = aggdraw.Path()
    for op in commands:
        if op[0] == 'M': p.moveto(*op[1:])
        elif op[0] == 'L': p.lineto(*op[1:])
        elif op[0] == 'C': p.curveto(*op[1:])
    d = aggdraw.Draw(image); d.path(p, None, aggdraw.Pen(color, width)); d.flush()


def ellipse(image: Image.Image, box: tuple, fill: str, outline: str | None = None, width: int = 1) -> None:
    ImageDraw.Draw(image).ellipse(box, fill=fill, outline=outline, width=width)



def soft_shadow(image: Image.Image, shape: tuple[int,int,int,int], color: tuple[int,int,int], opacity: int, blur: int, clip: Image.Image | None = None) -> None:
    shade_layer = Image.new('RGBA', image.size, (*color, 0))
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).ellipse(shape, fill=opacity)
    mask = mask.filter(ImageFilter.GaussianBlur(blur))
    if clip is not None: mask = ImageChops.multiply(mask, clip)
    shade_layer.putalpha(mask)
    image.alpha_composite(shade_layer)

@lru_cache(maxsize=1)
def body() -> Image.Image:
    im = Image.new('RGBA', (W, H))
    # Broad back hair and neck are separate from the face rig.
    curve(im, [('M',206,424),('C',160,540,164,727,213,810),('C',255,860,464,862,518,800),('C',553,690,562,526,511,408),('Z',)], '#161719', '#0d0f10', 5)
    curve(im, [('M',299,599),('C',303,652,300,689,277,725),('C',310,786,420,786,448,725),('C',426,690,418,651,422,592),('Z',)], '#a76e60', '#36252a', 4)
    curve(im, [('M',553,781),('C',620,793,673,858,698,943),('L',720,1120),('L',616,1200),('L',557,1094),('L',605,1020),('L',544,871),('Z',)], '#273641', '#1b252b', 4)
    curve(im, [('M',286,697),('C',242,706,171,741,131,791),('C',95,839,81,1039,62,1280),('L',661,1280),('C',642,1017,628,850,590,800),('C',554,753,486,716,439,697),('C',420,752,310,766,286,697),('Z',)], '#293643', '#14191d', 5)
    curve(im, [('M',288,707),('C',303,743,335,760,358,774),('L',307,821),('L',259,730),('Z',)], '#394957', '#1a2025', 3)
    curve(im, [('M',435,707),('C',420,743,388,760,358,774),('L',407,821),('L',462,730),('Z',)], '#394957', '#1a2025', 3)
    line(im, [('M',358,776),('C',365,921,367,1090,367,1280)], '#172026', 3)
    for y in (844, 925, 1005): ellipse(im, (358,y,366,y+8), '#aca59a')
    for x in (164,538): line(im, [('M',x,810),('C',x-4,905,x-20,992,x-30,1050)], '#51616c', 2)
    return im


@lru_cache(maxsize=1)
def face_base() -> Image.Image:
    im = Image.new('RGBA', (W, H))
    # Hair behind the silhouette, then a shaped human-like face.
    curve(im, [('M',211,287),('C',207,180,285,144,360,146),('C',462,141,518,213,516,317),('C',532,382,514,514,481,597),('C',450,648,269,652,235,592),('C',206,532,188,371,211,287),('Z',)], '#191b1e', '#101214', 5)
    ellipse(im, (197,384,251,468), '#ad7668', '#38282a', 3)
    ellipse(im, (472,384,527,468), '#ad7668', '#38282a', 3)
    line(im, [('M',215,405),('C',225,390,238,402,237,431)], '#7d554f', 3)
    line(im, [('M',509,405),('C',500,390,488,402,490,431)], '#7d554f', 3)
    curve(im, [('M',231,290),('C',233,212,278,181,359,180),('C',449,179,492,229,492,308),('C',493,391,481,492,453,552),('C',432,602,389,621,360,624),('C',325,621,285,601,262,555),('C',238,505,227,394,231,290),('Z',)], '#be8875', '#33262a', 4)
    # Soft clipped planes give the face volume instead of hard, flat bands.
    clip = Image.new('RGBA', (W,H))
    curve(clip, [('M',231,290),('C',233,212,278,181,359,180),('C',449,179,492,229,492,308),('C',493,391,481,492,453,552),('C',432,602,389,621,360,624),('C',325,621,285,601,262,555),('C',238,505,227,394,231,290),('Z',)], '#ffffff', None)
    face_mask = clip.getchannel('A')
    soft_shadow(im, (184,235,308,645), (62,35,38), 135, 38, face_mask)
    soft_shadow(im, (420,245,540,645), (60,37,43), 120, 40, face_mask)
    soft_shadow(im, (272,185,465,340), (246,191,161), 75, 35, face_mask)
    soft_shadow(im, (290,430,348,473), (175,79,82), 50, 18, face_mask)
    soft_shadow(im, (373,430,430,473), (175,79,82), 50, 18, face_mask)
    soft_shadow(im, (300,577,429,650), (64,39,40), 80, 26, face_mask)
    soft_shadow(im, (342,395,371,455), (255,206,176), 55, 14, face_mask)
    return im


def portrait(t: float, mouth: float) -> Image.Image:
    im = face_base().copy()
    # Brows move slightly before the gaze; closed lids are distinct states.
    worry = 3.0 * math.sin(t * 0.9)
    for x, direction in ((0, 1), (1, -1)):
        cx = 300 if x == 0 else 420
        line(im, [('M',cx-38,343+worry*direction),('C',cx-21,326+worry*direction,cx+18,325-worry*direction,cx+36,340-worry*direction)], '#3c292a', 6)
    # Blinks have a brief closed hold, and do not affect the gaze timing.
    blink_phase = (t + 0.4) % 3.8
    lid = max(0.0, 1.0 - abs(blink_phase - 0.13) / 0.13) if blink_phase < 0.26 else 0.0
    gaze = math.sin(t * 0.72) * 8
    for cx in (300,420):
        if lid > 0.8:
            line(im, [('M',cx-39,391),('C',cx-18,404,cx+20,404,cx+39,391)], '#35272b', 5)
        else:
            eye_h = max(5, 22 * (1-lid))
            ellipse(im, (cx-37,390-eye_h,cx+37,390+eye_h), '#ece8df', '#443337', 3)
            px = cx + gaze
            ellipse(im, (px-15,390-min(15,eye_h),px+15,390+min(15,eye_h)), '#65483c', '#35282a', 2)
            ellipse(im, (px-7,383,px+7,397), '#14151a')
            ellipse(im, (px-5,380,px,385), '#f3efde')
            line(im, [('M',cx-38,388-eye_h*.45),('C',cx-19,365-eye_h*.1,cx+21,365-eye_h*.1,cx+39,388-eye_h*.45)], '#35272b', 4)
    # Nose and a modest mouth envelope: amplitude, not a phoneme/viseme claim.
    line(im, [('M',357,398),('C',352,424,347,446,349,458),('C',353,463,366,463,370,459)], '#79564e', 3)
    ellipse(im, (345,458,351,463), '#725048'); ellipse(im, (370,458,376,463), '#725048')
    openness = max(0.0, min(1.0, mouth))
    if openness < .07:
        line(im, [('M',327,506),('C',345,512,377,512,395,506)], '#6c3e3f', 4)
    else:
        ellipse(im, (327,502,395,509+openness*22), '#4a282c')
        line(im, [('M',330,505),('C',347,500,376,500,393,505)], '#7d4e4a', 4)
    line(im, [('M',341,518+openness*15),('C',351,523+openness*15,371,523+openness*15,382,518+openness*15)], '#dfad99', 2)
    # Hairline and individually drawn light strands.
    curve(im, [('M',221,304),('C',216,192,271,157,362,157),('C',465,157,511,219,503,309),('C',473,273,442,263,422,239),('C',387,267,329,279,264,278),('C',254,298,242,313,221,324),('Z',)], '#202125', '#101214', 4)
    for offset in range(0, 120, 8):
        x = 250 + offset
        line(im, [('M',x,246),('C',x+28,190,x+83,181,x+116,188)], '#4a4546', 1.5)
    return im


def hand(t: float) -> Image.Image:
    im = Image.new('RGBA', (W,H))
    x = 10 * math.sin(t * 0.8)
    # Finger segments, a thumb and a sleeve attached to the bent arm.
    im2 = Image.new('RGBA', (W,H))
    curve(im2, [('M',501,1125),('C',484,1083,466,1038,457,994),('C',452,968,454,946,462,921),('L',440,839),('C',435,823,443,814,453,817),('C',462,819,468,834,473,849),('L',492,904),('L',484,812),('C',483,793,491,786,502,789),('C',512,791,515,801,516,814),('L',527,899),('L',529,802),('C',530,785,538,780,548,784),('C',558,788,557,798,557,810),('L',560,906),('L',570,830),('C',572,814,579,810,588,814),('C',596,819,595,829,594,841),('L',589,948),('C',587,986,582,1006,573,1027),('L',601,1116),('Z',)], '#b87f6e', '#38282a', 4)
    curve(im2, [('M',478,1025),('C',459,1008,440,989,423,971),('C',411,957,409,945,418,939),('C',427,933,438,940,448,949),('L',479,972),('C',484,986,488,1003,489,1019),('Z',)], '#b87f6e', '#38282a', 3)
    for x1 in (483,526,560):
        line(im2, [('M',x1,932),('C',x1+5,939,x1+8,943,x1+11,946)], '#916052', 2)
        line(im2, [('M',x1+2,923),('L',x1+10,928)], '#d39a84', 1)
    for bx,by in ((488,796),(533,791),(575,819)):
        ellipse(im2, (bx,by,bx+12,by+9), '#d9aa95')
    curve(im2, [('M',497,1097),('L',603,1090),('L',634,1190),('L',532,1222),('Z',)], '#30414c', '#1b252b', 4)
    im.alpha_composite(im2, (int(x),0))
    return im


@lru_cache(maxsize=4)
def sample_background(size: tuple[int,int]) -> Image.Image:
    w,h = size
    im = Image.new('RGB', (w,h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            glow = max(0, 1-math.hypot((x-w*.73)/(w*.85),(y-h*.42)/(h*.85)))
            px[x,y] = (int(12+25*glow), int(16+26*glow), int(20+30*glow))
    return im


def render_frame(t: float, mouth: float, size: tuple[int,int], background: Image.Image | None = None, occluder: Image.Image | None = None) -> Image.Image:
    w,h = size
    base = (background.convert('RGB').resize(size, Image.Resampling.LANCZOS) if background else sample_background(size).copy()).convert('RGBA')
    # Camera move applies to the character layer while the background stays put.
    breath = math.sin(t*1.5) * 1.8
    layer = body().copy()
    head = portrait(t, mouth).rotate(math.sin(t*.5)*1.2, resample=Image.Resampling.BICUBIC, center=(360,560))
    layer.alpha_composite(head, (0,int(breath)))
    layer.alpha_composite(hand(t))
    zoom = 1 + .015 * min(1, max(0,t/4))
    scale = min(w / W, h / H) * zoom
    character = layer.resize((round(W*scale), round(H*scale)), Image.Resampling.LANCZOS)
    base.alpha_composite(character, ((w-character.width)//2, h-character.height))
    if occluder is not None:
        base.alpha_composite(occluder.convert('RGBA').resize(size, Image.Resampling.LANCZOS))
    return base.convert('RGB')
