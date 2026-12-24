# History Documentary Editing Style Spec (Competitor Reference: WWI Documentary)

Measured and reverse-engineered from the 1h55m (`01:54:53`, `1280x720`, `30 fps`) reference documentary (`GwKj24d5h6EXYYXrQiE0+H3bCn48G3Ew.mp4`). This specification defines how **Nurautoklentga** should generate, plan, and render professional **history documentary videos** in code without relying on paid video generators.

---

## 1. Core Editing Formula (5 Repeating Scene Types)

The entire long-form documentary is built from **5 repeatable, high-retention visual templates**:

### A. Animated Historical Maps (Primary Visual Engine)
Reference style resembles **GeoLayers / MapTiler** vector maps (`MapTiler · © OpenStreetMap contributors`).

- **Recommended open-source stack:** `d3-geo` + `topojson-client` + `world-atlas` (or `MapLibre GL` / `MapTiler`) rendered deterministically inside **Remotion** (`remotion-dev/remotion`, AI skill: `remotion-dev/skills`) at `30 fps`.
- **Measured Color Palette:**
  - **Central / primary bloc (e.g. Germany, Austria-Hungary, Italy):** warm ochre / muted yellow (`#c9ad59` / `#d4b85e`)
  - **Opposing bloc / Entente (e.g. France, Britain, Russia):** muted terracotta / warm brown (`#b57e58` / `#a6704d`)
  - **Disputed / highlighted conflict zone (e.g. Alsace-Lorraine, occupied regions):** deep burgundy / crimson (`#6e323c` / `#7b2e37`)
  - **Neutral countries:** desaturated olive green (`#8d9674`)
  - **Sea / Ocean:** muted slate blue-grey (`#556873` / `#4e616d`)
- **Required Map Animations:**
  - **Animated region fill:** smoothly transition a country/territory from neutral olive to faction color on the narration beat.
  - **Animated front lines:** bright yellow polyline (`#ffd83b`, subtle glow) drawn progressively along borders/trenches.
  - **Curved campaign arrows:** bold directional arrows (e.g., *Schlieffen Plan*, *Plan XVII*) animating along Bezier curves from source to target.
  - **Location pins & city labels:** sharp red drop-pin (`#c8232c`) + clean white/black-outlined serif label (`Vienna`, `Belgrade`, `Sarajevo`).
  - **Frontline icons:** small national flags + simple troop/corps silhouettes along the front.
  - **Parchment treaty scrolls:** aged tan paper card with thin dark border and ruled lines placed over the map (`Triple Alliance`, `Reinsurance Treaty`).
  - **Data callouts:** bold serif percentage losses directly on regions (e.g. `13% Territory`, `10% Population`).
- **Finish on every map frame:** soft dark 4-edge vignette, faint paper/parchment grain overlay, classic serif typography (`Georgia` / `Times`-style).

### B. Background-Removed Character Cutouts (2.5D Portrait Stack)
- **Recommended open-source tool:** **`rembg`** (`danielgatis/rembg`, Python U2-Net / BiRefNet) or `briaai/RMBG-2.0` to strip backgrounds from archival portraits into transparent PNGs.
- **Staging (reference `00:18 – 00:30`):**
  - Place **2–5 cut-out historical figures** over a pure near-black / softly textured dark background.
  - Reveal them sequentially (left-to-right or back-to-front) with slight ease-out slides and **depth scaling** (foreground figures larger, midground figures smaller).
  - Apply subtle **RGB chromatic aberration** (red/cyan split) along bright edges so cutouts feel integrated and cinematic rather than flat pasted stickers.
- **Alternate map overlay mode (reference `07:00`):** circular cropped portrait frame with a thin gold/dark ring hovering beside a treaty scroll over the animated map.

### C. White-Bordered Archival / Polaroid Cards + Impact VFX
- **Staging (reference `00:08 – 00:16`, `08:40`):**
  - Softly blurred archival location background (darkened).
  - Slight tilted **white-bordered photo/painting card** slides in with subtle drop shadow.
  - High-contrast **yellow serif name/title caption** with faint glow underneath (`Gavrilo Princip`, `HMS Dreadnought`).
  - Optional dramatic impact VFX overlay on assassination/battle beats (e.g. subtle **blood-splatter PNG** or ember/smoke burst).

### D. Archival Footage & Vintage B&W Photos (Film Grade)
- **Source:** free public-domain imagery via **Wikimedia Commons API** (portraits, maps, battleships, trenches, treaties, flags).
- **Motion:** continuous slow **Ken Burns** push-in (`1.00x → 1.08x`) or gentle horizontal pan — never a dead static image.
- **Grading:** subtle film grain, soft vignette, light edge chromatic aberration.
- **Date lower-third badge:** crisp centered pill/box at bottom (`1914`, `1879`, `1908`, `June 28, 1914`, `July 23, 1914`, `May 1915`, `November 11th, 1918`).

### E. Chapter Cards & Transitions
- **Chapter / year cards (reference `02:40`, `07:20`, `16:00`):** dark charcoal textured/chalkboard background with centered serif title (`Chapter 1: ...`, `1890`, `VIDOVDAN / St. Vitus Day`) in crisp white, muted gold, or crimson accent.
- **Accent transitions:** occasional **red/pink ink-flash or light-leak** (`00:04`) on major dramatic beats.

---

## 2. Production Architecture & Pipeline

| Stage | Recommended Tool / Library | Role |
|---|---|---|
| **Storyboard & Script** | Nurautoklentga AI (`script.prompt.ts`) | Divide narration into 5 scene types (`map`, `cutout_stack`, `polaroid_card`, `archival_pan`, `chapter_card`) with exact timestamps, country codes, dates & portrait names |
| **Archival Assets** | Wikimedia Commons API | Auto-fetch public-domain portraits, historic photos, flags |
| **Cutouts** | `danielgatis/rembg` (Python) | Remove portrait backgrounds → transparent PNGs |
| **Map Animation** | `d3-geo` + `topojson-client` + `world-atlas` | Programmatic colored borders, zoom/pan, animated frontlines, curved arrows, pins |
| **Video Composition** | `remotion-dev/remotion` (+ `remotion-dev/skills`) | Deterministic 30 fps React/TypeScript scenes |
| **Final Encode & Grade** | `ffmpeg` | H.264 MP4 (`1280x720` or `1920x1080`, `30 fps`, AAC stereo) + vignette, film grain, loudness normalization (`-14 LUFS`) |

---

## 3. Recommended Storyboard JSON Schema (Per Shot)

When generating shot lists for history documentaries, emit structured scene objects:

```json
{
  "timestamp": "00:38-00:48",
  "sceneType": "map | cutout_stack | polaroid_card | archival_pan | chapter_card",
  "narration": "Spoken line for this beat",
  "mapSpec": {
    "focusRegion": "Europe",
    "highlightCountries": [
      { "iso": "DEU", "color": "#c9ad59", "label": "Germany" },
      { "iso": "FRA", "color": "#b57e58", "label": "France" }
    ],
    "arrows": [{ "from": "DEU", "to": "FRA", "label": "Schlieffen Plan", "color": "#ffd83b" }],
    "pin": { "label": "Sarajevo", "date": "June 28, 1914" }
  },
  "cutouts": ["Wilhelm II", "Nicholas II", "Franz Joseph I"],
  "dateBadge": "1914",
  "transition": "cut | crossfade | ink_flash"
}
```

---

## 4. Quality Checklist Before Full Render
- Never hold a single static map or photo for more than `6–10 seconds` without a zoom, pan, new region highlight, arrow draw, or card overlay.
- Always apply vignette + subtle film grain + consistent serif font family across every scene type.
- Keep country color assignments **locked across the entire video** (never swap a faction's color between scenes).
- Verify portrait cutouts have clean hair/shoulder edges (no leftover rectangular white boxes).
- Keep date badges consistent in position and style across the whole documentary.
