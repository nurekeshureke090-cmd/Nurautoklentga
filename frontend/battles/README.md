# Alesia • historical battles
CPU-based software rasterizer. Run npm run render:battles from frontend on Linux (Bash, g++, gzip and FFmpeg or npm). The build stores reusable renders under .next/cache and exports to public/battles. No client GPU required. To edit the English cards run python titles.py and gzip -knf titles.raw with Pillow and DejaVu fonts in this directory. 12 scenes of 120 frames. Terrain and unit counts schematic.

For companion Remotion authoring guidance run the optional installer from the repository root:
```
npx skills add https://github.com/remotion-dev/skills --skill remotion-maps remotion-render
```
Reference revision used during development: 82b4a2d87e24bab5384976b91a8aa2ed3da4162a. The native renderer does not require Remotion.
