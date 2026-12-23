"""Original coded side-view person, with reaching and frightened poses."""
from __future__ import annotations
import math
from PIL import Image, ImageDraw
from rig import curve, line
from room_walk_v2 import CYCLE, foot_pose, limb, draw_hand

def mix(a: float, b: float, amount: float) -> float:
    return a * (1-amount) + b * amount


def person(t: float, reach: float = 0, fear: float = 0) -> Image.Image:
    im = Image.new('RGBA', (240, 400))
    d = ImageDraw.Draw(im)
    gait_t = min(t, 4.95)
    phase = 2 * math.pi * gait_t / CYCLE
    bob = 2.5 * math.cos(2 * phase) if t < 4.95 else 1.2 * math.sin(t*2)
    hip = (113, 235 + bob)
    # Back leg and arm are drawn behind the torso; legs have independent knees/feet.
    def leg(offset: float, back: bool) -> None:
        forward, lift = foot_pose(gait_t, offset)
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
    swing = foot_pose(gait_t, 0)[0] * .55
    elbow = (mix(101-swing*.6, 80, fear), mix(195+bob, 125+bob, fear))
    wrist = (mix(101-swing, 70, fear), mix(231+bob, 108+bob, fear))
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
    line(im, [('M',135,74+bob-fear*5),('C',140,71+bob-fear*7,145,72+bob-fear*7,148,75+bob-fear*5)], '#352b2a', 2)
    blink = fear < .2 and ((t + .35) % 3.3) < .11
    if blink:
        line(im, [('M',139,79+bob),('C',143,81+bob,147,80+bob,150,78+bob)], '#272122', 2)
    else:
        curve(im, [('M',138,78+bob),('C',142,74+bob-fear*4,147,75+bob-fear*4,150,78+bob),('C',147,81+bob+fear*4,142,82+bob+fear*4,138,78+bob),('Z',)], '#d7d1c5', '#302727', 1)
        d.ellipse((144,76+bob,147,80+bob),fill='#292b2c')
        d.point((145,76+bob),fill='#eee9df')
    line(im, [('M',141,84+bob),('L',145,91+bob)], '#8d6a5d', 1.3)
    if fear > .2:
        d.ellipse((144,98+bob,153,104+bob+fear*6), fill='#392525', outline='#6d4a46', width=1)
    else:
        line(im, [('M',143,100+bob),('C',147,101+bob,150,101+bob,153,99+bob)], '#654b44', 2)
    profile = im.crop((75,20,170,126)).resize((82,91), Image.Resampling.LANCZOS)
    im = body_im
    im.alpha_composite(profile, (85, 35))
    d = ImageDraw.Draw(im)
    # Front swinging sleeve and hand.
    shoulder2 = (89, 157 + bob)
    elbow2 = (mix(mix(90+swing*.55, 118, reach), 117, fear), mix(mix(195+bob, 165+bob, reach), 131+bob, fear))
    wrist2 = (mix(mix(96+swing, 145, reach), 145, fear), mix(mix(230+bob, 161+bob, reach), 110+bob, fear))
    limb(im, shoulder2, elbow2, 27, 23, '#82725d')
    limb(im, elbow2, wrist2, 23, 18, '#7d6e5b')
    draw_hand(im, wrist2[0], wrist2[1], '#ad897a')
    return im
