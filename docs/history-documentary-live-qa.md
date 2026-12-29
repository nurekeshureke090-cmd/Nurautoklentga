# Live Studio QA — 29 Dec 2026

A separate test work was created in production Studio: “The Silk Road in 1300: How Trade Connected East and West”, five-minute English history documentary, existing free Piper Norman voice. Standard server AI produced 576 words in 16 parts, but the same generic sentences were repeated twice and each part recycled the same filler sentence. This is not acceptable narration and was not submitted to TTS. No paid provider was enabled and nothing was uploaded to YouTube.

Changes: detect repeated long sentences and the observed generic fallback text for history projects. Keep invalid drafts available for editing but stop before TTS. Add plain-text narration editor for history projects before any dependent voice/images/media exist. Editing preserves exact paragraph text and generates estimated timestamps; no automatic fact verification. Existing downstream media are not reset or deleted. Create a separate script work if media already exists.

Pending end-to-end: deploy the editor to a verified preview, enter a reviewed narration, synthesize real audio, generate/import original images, inspect maps/portraits, export MP4, and inspect output. Previous GitHub CI runs stopped at the preexisting strict 2D reference-channel research step; production has not been replaced by the documentary branch.
