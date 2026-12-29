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


## Documentary production audit and implementation gates

Use the existing `docs/history-documentary-style.md` as an earlier reference observation, not proof that every final video frame was independently checked. The next reference review must cover representative scenes across the full duration plus dense samples around transitions; log timecodes, layer order, easing, typography, grade, narration alignment and audio independently. Create original graphics and use licensed archival assets rather than copying the competitor's footage, music or graphics.

### Load the official Remotion skill before development

From the project root, install the upstream package with `npx remotion skills add` (official repository: https://github.com/remotion-dev/skills). For this project read the router and its Maps, Markup, Interactivity, Captions, Render and SaaS references. In Markup, pay special attention to video matting, images, motion blur, multi-scene video, timing, transitions, text and color correction. Do not run sample scripts or add dependencies without reviewing their purpose and compatibility. Use the existing Remotion version and shared preview/export composition; do not upgrade automatically.

### Current implementation gaps (static code audit)

- `frontend/src/lib/docu/plan.ts`: `historyFlowItems` cycles visual roles irrespective of narration; `applyCompetitorMontage` selects only one coded map and assigns a generic theme from the entire script. Replace this with semantic beat selection and per-scene evidence, not a fixed rotation or a forced map. Preserve original media when no validated map is available.
- `themeFromScript` currently groups countries by match order and creates lines from place mentions; neither geographic proximity nor mention order proves an alliance or route. Require cited, date-appropriate boundaries, verified events and explicit scene metadata. A present-day atlas is only a labelled locator/schematic, not a historical boundary source. Do not reconstruct detailed real-world attack sequences.
- `frontend/src/components/docu/history-map.tsx`: animate region visibility, camera position, valid labels and route reveal using the same geographic transform for all layers. Ensure markers, fills and text have coherent timing and appropriate attribution.
- `frontend/src/lib/archive-photos.ts` obtains public-domain/CC0 archival images but the ordinary JPEG can still have its original background. `portraitLayers` in `plan.ts` accepts ordinary images; it is not proof of background removal. Precompute a real alpha matte with a reviewed segmentation tool such as https://github.com/danielgatis/rembg (review model license and runtime separately). Verify alpha coverage and hair/shoulder edges; cache result with source, and use a framed archival photo if alpha validation fails. Do not pass raw JPEGs as cutouts.
- The existing `alien-dance/cutout.ts` flat-background flood fill is suitable only for simple backgrounds; do not use it as the sole solution for complex archival imagery.
- `frontend/src/components/montage/RemotionPreview.tsx` already has PortraitStack, HistoryMap, date labels, chapter cards and ink flashes. Reuse these components with data-driven layer timing for 2.5D depth, and preserve the same frame output in `useMp4Export.ts`.

### Acceptance checklist for the next implementation

1. Produce a short original proof-of-concept with at least one verified map shot, a transparent layered portrait shot, an archival card, a date/chapter card and an ordinary archival shot.
2. Check each shot against the narration with source/date metadata; avoid false map history, unlicensed assets and unsupported claims. Never invent an event or date.
3. Verify cutout alpha on both light and dark backgrounds, no rectangular matte, no halos, no clipping; sequence 2–5 figures only if relevant and individually sourced.
4. Compare player and MP4 at identical frames; validate transitions, audio synchronization, map layer alignment, readability, missing assets and export.
5. Run existing history and montage tests plus targeted tests covering multiple map beats, evidence-gated routes, preserved media, invalid alpha fallback and missing metadata. Run type-check. Do not claim a successful render or tests unless actually executed.
