# See vision skill: source and integration boundary

Source: https://github.com/oil-oil/see-skill, revision `ae0b7abb38ad20d8dacd347294ec59b62dd77c21`, MIT; see LICENSE. This is a project-local copy, not a global agent installation.

The upstream skill's Python CLI uses local files, credential/config discovery, arbitrary base URLs, shell subprocesses, provider retry/failover and Markdown files. It is **not executed by the website**, installed globally, or granted access to user credentials. Those behaviours are incompatible with request-scoped serverless execution and privacy. No upstream onboarding or credential UI is launched.

The web integration in `frontend/src/app/api/visual-match/route.ts` adapts the skill's actual-image multimodal approach: visual descriptions of real images and joint reasoning about their relationships, using the existing explicit Gemini/Groq selection. Images are reduced before being sent, only after the user consents, and in bounded batches. The site does not claim OCR alone is semantic vision; videos are excluded. The resulting card placement is a proposal based on visual descriptions, not a guarantee. The upstream CLI and the adapted implementation are distinct; they have not been tested against live external accounts.
