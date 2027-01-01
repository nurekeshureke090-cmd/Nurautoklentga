# Alesia • Blender edition

The dashboard plays and exports the finished Alesia reconstruction. Scenes are scripted in Blender Python, with separate Roman and Gallic character meshes, shield poses, sword attacks, terrain and cavalry. The terrain and army sizes are illustrative. Historical basis: Caesar, Gallic War VII, 68–89.

## Production

The frontend build runs bash battles/cloud.sh, combining 16 H.264 cuts in narrative order with the English narration, action and score in reels/mix.m4a. It exports the HD master, a lower bandwidth version and a poster under public/battles. Both files must decode with 1440 frames and include audio. The existing C++ experiment remains available separately via render.sh and must not run in the production build.

## Rebuilding geometry

Use Blender 4.3 with Cycles, FFmpeg with x264 and minterpolate, and Python with Pillow and NumPy. Set ALESIA_TITLE_FONT and ALESIA_LABEL_FONT to absolute paths to Cormorant Garamond Bold and Inter Bold TrueType fonts. In a fresh working tree run bash battles/rebuild.sh. The renderer resumes from existing PNGs. To regenerate a shot, move the corresponding source frames out of frames before rerunning. The full render has 720 camera samples at 896 × 504 and 12 fps. The grade pass adds the projected wall markers and labels. Each cut is independently motion interpolated to 24 fps and scaled to 1280 × 720. Commit the new cuts along with the script changes. Build servers require only the cuts and the mix. No client-side Blender installation is needed.
