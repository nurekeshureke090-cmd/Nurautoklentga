# Alesia • Cycles

The interactive Three.js storyboard, classic Blender scene and Cycles film are independent. The dashboard serves pre-rendered cuts assembled by cloud.sh, with English narration from reels/mix.m4a. It never starts Blender on a visitor's computer.

## Native render
From this folder with Blender 4.3.2 and FFmpeg installed, use a fresh empty frames folder per profile. START is a zero-based frame index. Each call handles up to 48 frames. The assembly checks resolution, decoded count and both streams.

```bash
export ALESIA_PROFILE=studio COUNT=24
for ((i=0;i<COUNT;i+=48)); do START=$i bash cycles-cut.sh || exit 1; done
bash cycles-assemble.sh
```

Studio uses 720p at 16 samples, 32 for portraits. Master uses 1080p at 48 and 96 samples. Both use native 24 fps. Use COUNT=1440 for the full minute. A single batch is a useful speed test before committing to the compute cost of up to 30 batches. Keep each batch in its own workspace on parallel runners. The assembled alesia-cycles.mp4 is a separate export. It does not replace the website movie automatically.

## Website cut
The lighter balanced profile renders at 896×504 and 12 fps. Post-production adds graphics, interpolates within each cut and scales to 720p. The resulting 24 fps file and its 480p alternate are delivered on the site.

## Attribution
face.obj is the unmodified canonical_face_model.obj from Google MediaPipe
https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj
Copyright The MediaPipe Authors. Distributed under Apache License 2.0, included in LICENSE.mediapipe. The renderer reshapes and colors the mesh in memory and adds hair, eyes, ears and equipment.
