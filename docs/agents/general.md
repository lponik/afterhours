# General context

## Product and stack

A browser-based local listening room for assessing music through a fictional nightclub PA. Palma Terrace is an assumed semi-open venue, not a measured recreation. Audio files remain local; there is no backend/account flow. DAW monitoring uses a user-selected audio/loopback input, not a native VST3/AU plugin.

Stack: React 19, TypeScript, Vite, Three.js, React Three Fiber/Drei, Zustand, Web Audio. Python is optional offline acoustic preparation/analysis tooling.

## Source map

| Location | Responsibility |
| --- | --- |
| `src/App.tsx` | Transport, files, live capture, room controls, diagnostics UI |
| `src/state/store.ts` | Acoustic settings, position, graphics quality and persisted production preferences |
| `src/venues/terrace.ts` | Shared venue, speakers, positions, material data and acoustic defaults |
| `src/venues/acoustic-v3.ts` | V3 propagation, reflections, PA assumptions and decay |
| `src/audio/` | Playback/capture routing, analysis, convolution and DSP |
| `src/production/` | Shared music interpretation, director, cues and dance math |
| `src/scene/` | Venue/camera, lasers, screens, effects and instanced crowd |
| `src/components/` | External production and diagnostic panels |
| `src/workers/` | Acoustic generation and asynchronous music analysis |
| `public/acoustics/` | Prepared HRTF/BRIR binaries, provenance and calibration manifest |
| `scripts/` | Reproducible offline preparation and diagnostics |
| `tests/` | Vitest mathematical/DSP/production checks and Playwright scenarios |

## Commands

Run commands from the repository root. The current local checkout is `~/Projects/afterhours`; do not hard-code this user-specific path into application code.

```sh
npm install
npm run dev             # localhost URL printed by Vite
npm test                # Vitest
npm run build           # TypeScript + production Vite bundle
npm run test:e2e        # Playwright; requires working Chrome launch
```

Vite also builds `/diagnostics.html` (legacy diagnostics) and `/v3-validation.html` (native V3 audio checks). Do not confuse a passing build or offline render with a real-device integration test. Chrome launch has previously failed with SIGABRT in the agent environment; disclose that if it recurs rather than counting scenarios as passed. The Three.js bundle currently produces a size warning.

## State and UI contracts

Zustand persists **production and graphics quality**, not the whole acoustic/transport state. The storage key remains `afterhours-production-v2`, with schema version 3 and legacy-preset migration. Preserve migration behavior when changing persisted data. Do not rename the key casually or wipe existing preferences.

Keep controls outside the nightclub viewport. Preserve attendee camera perspectives, transport, dry/club comparison, local file handling and DAW input error handling. The production UI exposes five presets and reduced flashing; internal rendering parameters are not a reason to restore excessive customization.

## Validation and maintenance

Use focused deterministic tests for DSP, cue state and continuity changes; build after TypeScript changes. For visuals, also check playback, camera/position changes, preset changes and density/quality changes in a browser. For audio, test stereo routing, stale requests, rapid controls and continued playback. Record before/after performance under identical conditions when making performance claims.

Recent work had 47 passing unit tests; treat this as history, not a replacement for running the current suite. Existing reports may mention preserved hashes or older counts that intentionally change during subsequent work. Do not edit historical snapshots to make regressions pass.

Keep dependencies, `.venv`, build outputs, test artifacts and scratch work out of source control according to `.gitignore`. Put temporary investigation in `work/`. Do not accidentally initialize/commit a parent or home-directory repository when working with Git.

Current compact toolbar: brand is only “after hours”; one Settings cog groups Production settings, Room settings and Audio input. The separate fullscreen action uses native fullscreen without immersion/autohide mode. The old Loop and Immerse buttons and song subtitle are removed. Local tracks default to non-looping playback. Listening position is centered and the waveform has more vertical/horizontal editing space. Keep old e2e selectors aligned with these grouped entry points when extending UI tests.

Room and Production preferences now open below the venue with centered 860px content containers. Production is no longer a stage-grid side column; keep the venue mounted/full-width when toggling settings. Both panels scroll within bounded heights and collapse to a centered single-column form on small screens. Audio input keeps its existing modal.
