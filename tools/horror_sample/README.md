# Experimental coded portrait sample

A standalone, original Pillow/aggdraw frame-by-frame rig; it does not call a video-generation service or use reference stills. The gradient background is synthetic. The demo mouth follows a preset oscillation, **not voice**. There is no narration, soundtrack, phoneme lip-sync, storyboard, website integration, or full-video renderer. This is a rough visual/motion study, not a claim of matching the reference videos. It does not touch browser projects or saved media.

Use Python 3.10+ and install the isolated dependencies:

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r tools/horror_sample/requirements.txt
python tools/horror_sample/render.py sample.mp4
python -m unittest discover -s tools/horror_sample/tests
```

Defaults are 4 seconds, 360×640, 30 fps, silent H.264 MP4. For optional custom empty background and transparent foreground, pass `--background path.png --occluder path.png`. They are stretched to the output frame. `--width`/`--height` may be set for other aspect ratios (the character remains portrait and is centered). The command refuses to overwrite an existing output. FFmpeg is supplied by imageio-ffmpeg; render speed varies by machine. Only use images that you have permission to use.

## Single room walking study

`python tools/horror_sample/room_walk.py room-walk.mp4` renders one 6-second 16:9 shot at 960×540 and 30 fps. Its empty room plate was AI-generated for this prototype; the person and movements are drawn in code, not generated video. The locally synthesized footstep thumps are timed to approximate heel contacts; wind-like ambient noise is synthesized and mixed with them. The movement, sound and visual style are experimental and not matched to any reference. No narration or story is included. Do not interpret this as a finished website feature.

## Room walking study v2

`python tools/horror_sample/room_walk_v2.py room-walk-v2.mp4` produces a separate 1280×720 preview. It uses an original AI-generated empty room, a coded foreground table, a coded figure with simplified face/hair/hands/clothing, a stance-locked walking cycle, contact shadow, cool rim, dust, a gentle 2D push-in, and synthesized stereo ambience and step impacts. Step positions are timed to the foot contact cycle, but perceived sync and sound quality require human review. The output is not a finished 1080p production part. It has no approved narration, phoneme-level lip sync, model sheet, shot sequence, measured loudness master or application integration. The character remains simplified and does not pass the reference fidelity gate; no parity is claimed.

## Jump-scare and reaction experiment

`python tools/horror_sample/jump_scare.py jump-scare.mp4` renders a 10-second 1280×720 scene using a separately generated empty architecture background. All figures and the door are drawn in code. A walk transitions into an arm reach, a simplified hinged door opens, an original creature approximately twice the person's visible height appears, the person recoils with a frightened expression and raised hands, and a brief flash, camera shake, synthetic whoosh/impact and heartbeats occur. This is a rough experimental animation, not a real 3D door or reference-quality character acting. No video generator or user voice is used. It is not integrated into the application.
