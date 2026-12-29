# AI portrait masks and historical maps

## Installation

From frontend: `npm ci` then `npm run install:history-assets`. Normal builds also attempt the installer, but network failures are nonfatal so unrelated studio features remain usable. Verify assets before publishing. The installer downloads and validates 4.57 MB U2NetP ONNX weights (SHA256 fixed in script, upstream rembg MD5 independently verified) and copies required ONNX Runtime 1.18 WASM files. ONNX Runtime is already a pinned dependency. The model is a saliency-mask model, not identity recognition or guaranteed semantic person segmentation. Images are inferred locally in a dedicated worker; no portrait uploads.

The installer caches four common unmodified historical snapshots (1914, 1920, 1938, 1945) and upstream GPL-3.0 license/notice. Other exact available years load lazily from the pinned historical-basemaps GitHub revision and are projected before preview/export. Data source: https://github.com/aourednik/historical-basemaps/tree/2bc211ee968eef5706857a171e68c199ae47c80f ; license https://github.com/aourednik/historical-basemaps/blob/2bc211ee968eef5706857a171e68c199ae47c80f/LICENSE . The data is separate from app code; retain license and upstream source. No false interpolated historical borders: for two available years a visual crossfade shows the two independently sourced snapshots. Unsupported years retain a labelled modern locator if possible, otherwise the original source image. Snapshot graphics indicate approximate borders and source. Review all maps against specialist references before publication; the upstream dataset is explicitly work in progress.

## Pipeline
- Studio preparation: retrieve eligible archival portrait, use existing alpha/chroma fast path, else run U2NetP in WASM worker; validate predicted mask, crop as PNG or use framed original if unavailable/unreliable. A saliency mask can select the wrong subject or miss hair/details: inspect preview. Original photograph never overwritten.
- Historical geographic beats with exact supported dates use historic layers; modern place lookup remains fallback. Project data into serializable SVG paths before rendering so preview and exported MP4 do not need to download historical geography.
- Existing narration, shot timings and original media are preserved. No reference-video assets or music are reused.

## Checks
Focused Node unit tests cover normalization, alpha rejection, BCE/CE snapshot matching, and projection. Local installation verified the model checksum and four source snapshots; Node WASM inference produced a usable mask from a synthetic silhouette and the real 1914/1920 datasets projected successfully. The exact worker was bundled for a standalone Chromium smoke test and returned the expected alpha dimensions and foreground. Next.js production bundling, real-photo quality and full MP4 export must still be tested in the deployed studio before merging. 
