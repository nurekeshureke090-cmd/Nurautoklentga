---
name: nurauto-history-documentary
description: Build and maintain NurAuto's archival historical-documentary video editing preset.
---

# NurAuto Historical Documentary Editing

Use this skill when changing the montage pipeline, Remotion preview, or browser MP4 export for historical documentary videos.

## Official GitHub skills

- Remotion Agent Skills: https://github.com/remotion-dev/skills
- Best practices: https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices
- Maps: https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices/remotion-maps
- Markup: https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices/remotion-markup
- Rendering: https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices/remotion-render
- Captions: https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices/remotion-captions

For a local Remotion installation, official skills can be installed with: npx remotion skills add.

## Project constraints

- The app uses Remotion Player and @remotion/web-renderer for browser-side preview and MP4 export.
- The same MontageComposition must render in preview and export.
- Drive animation from useCurrentFrame(), useVideoConfig(), and Remotion interpolation. Do not rely on CSS keyframe animations or browser timers.
- Keep animation deterministic so one frame is identical in preview and export.
- Keep existing 2D animation and other montage looks unchanged unless the user selects this preset.
- Do not introduce a paid map provider or API-key requirement.
- Do not treat modern borders as historical borders. A route without grounded coordinates must be labelled as a schematic.
- Do not fabricate city names, dates, battles, or historical claims from a visual prompt.

## Reference visual language

- Archival photos with slow Ken Burns movement, restrained film grain, vignette and warm contrast.
- Chapter cards: charcoal texture, serif typography, muted gold and crimson accents.
- Map visuals: geographic base image, progressive route stroke, labelled pins and restrained paper texture.
- Portraits: use separate transparent cut-outs when available; reveal back-to-front with depth and eased movement.
- Archival photo cards: light paper border, gentle tilt, shadow and serif caption.
- Transitions: cross-dissolve by default; occasional short ink/light-leak flash on chapter changes.

## Quality checks

1. Check a normal image shot, a map shot, a portrait shot, and a chapter start.
2. Confirm source images and voice timing are unchanged.
3. Compare Player preview and browser MP4 renderer at the same frame.
4. Verify every optional overlay handles missing assets without crashing.
5. Run npm run type-check and the history-documentary unit test.


## Verified geographic route overlays

- Preserve a scene's `mapOverlay` metadata instead of replacing it with generated placeholder coordinates.
- A geographic route must include verified GeoJSON-order coordinate pairs `[longitude, latitude]` and the exact geographic bounds of the map plate.
- Project those coordinates into the supplied map bounds and animate the SVG stroke deterministically with Remotion's current frame.
- Validate every coordinate and reject routes outside the supplied bounds.
- If coordinates or map bounds are missing, keep the clearly labelled `SCHEMATIC — NOT TO SCALE` fallback. Never present invented endpoints as historical facts.
- Display a source note when provenance is supplied.
- Follow the official Remotion Maps skill: https://github.com/remotion-dev/skills/tree/main/skills/remotion-best-practices/remotion-maps (MapLibre is the preferred option when a live, keyless map plate is explicitly required; preserve provider attribution and render deterministically).
