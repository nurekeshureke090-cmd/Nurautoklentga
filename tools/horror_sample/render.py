"""Render a silent, synthetic experimental portrait clip, not a story video."""
from __future__ import annotations

import argparse
import math
from pathlib import Path

import imageio_ffmpeg
from PIL import Image

from rig import render_frame


def demo_mouth(t: float) -> float:
    # Artificial acting only; not audio-driven or phoneme-accurate.
    return max(0.0, math.sin(t * 7.0)) * 0.55


def render(output: Path, width: int, height: int, seconds: float, fps: int,
           background: Path | None = None, occluder: Path | None = None) -> None:
    if width < 64 or height < 64 or width > 1920 or height > 1920 or width % 2 or height % 2:
        raise ValueError('Width and height must be even numbers between 64 and 1920')
    if not 0 < seconds <= 30 or not 1 <= fps <= 30:
        raise ValueError('Duration must be 0–30 seconds and FPS must be 1–30')
    if output.suffix.lower() != '.mp4':
        raise ValueError('Output must be an .mp4 file')
    if output.exists():
        raise FileExistsError(f'Refusing to overwrite {output}')
    bg = Image.open(background).convert('RGB') if background else None
    fg = Image.open(occluder).convert('RGBA') if occluder else None
    output.parent.mkdir(parents=True, exist_ok=True)
    writer = imageio_ffmpeg.write_frames(str(output), (width, height), fps=fps,
                                          codec='libx264', macro_block_size=1,
                                          output_params=['-movflags', '+faststart'])
    try:
        writer.send(None)
        for frame in range(max(1, round(seconds * fps))):
            t = frame / fps
            writer.send(render_frame(t, demo_mouth(t), (width, height), bg, fg).tobytes())
    finally:
        writer.close()


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('output', type=Path, help='New .mp4 path; existing files are not overwritten')
    p.add_argument('--width', type=int, default=360)
    p.add_argument('--height', type=int, default=640)
    p.add_argument('--seconds', type=float, default=4)
    p.add_argument('--fps', type=int, default=30)
    p.add_argument('--background', type=Path, help='Optional empty background image; stretched to frame')
    p.add_argument('--occluder', type=Path, help='Optional transparent PNG foreground; stretched to frame')
    args = p.parse_args()
    render(args.output, args.width, args.height, args.seconds, args.fps, args.background, args.occluder)
    print(f'Saved silent experimental sample: {args.output}')


if __name__ == '__main__':
    main()
