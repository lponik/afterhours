# Advanced production update

## Implemented

A new persistent `src/production/sequencer.ts` separates discrete cue decisions (20 Hz) from render interpolation. It maps intro/groove/breakdown/buildup/pre-drop/drop/peak/outro to independently smoothed brightness, density, movement and per-projector gains. Quiet sections have substantially lower light targets; full fixture activation is reserved for drops. Four fixture-selection modes alternate sides, select pairs, isolate a projector or chase groups. Existing five preset identities and eight-pattern families are retained.

Normal cue durations vary deterministically across 16/32/64/128 beats; confident changes wait for estimated bar boundaries, with immediate meaningful section/drop changes. This is heuristic scheduling, not verified phrase recognition. Existing multiband/flux/baseline/tempo/section/drop analysis is reused; no new audio analyser or acoustic processing is added.

A shared accent envelope has attack/decay and a minimum 0.55-second start interval (at most two generated accent starts in any rolling second). The independent fast blinder oscillator was removed. Reduced flashing suppresses these accents; Enable rhythmic accents defaults off. This gate is not a certified photosensitivity assessment of all moving pixel patterns.

`src/production/structure.ts` indexes asynchronous file analysis into beat times, estimated downbeats, 32-beat phrase candidates, confidence-labeled section changes and impacts. These are derived from the existing tracker, not a new offline beat/downbeat model. No actual host transport API is available in the browser loopback workflow, so host BPM is not fabricated.

World-space cylinders and fixture origins were already present; a camera-parenting bug was not established. Beam endpoints are now bounded to the assumed room extents and physical fixture/beam histories remain stable. Perspective changes were visibly confirmed in a synthetic front/rear test. Endpoint bounds do not implement full obstacle ray intersection/diffraction.

`DropEffects` now uses one persistent instanced plane pool (32/64/96 visible particles by quality) and one shared soft-edge shader. Four booth emitters have deterministic turbulent rise, expansion and fade over 3.8 seconds. Quad centers use model/view/instance transforms; only the particle surface faces the camera. Confirmed drops start bursts with a 12-second cooldown; seeks suppress known drops. Current triggering uses drops, not an unvalidated additional phrase-impact detector. Particles use CPU transform updates with shader billboarding/soft edges, not fluid simulation. Existing crowd, screens and V3 sound routing remain intact; screens now share the reduced section brightness.

## Files and diagnostics

- `src/production/sequencer.ts`: cue/fixture/contrast/accent/cannon state.
- `src/production/director.ts`: integration and seek handling.
- `src/production/structure.ts`, `src/workers/music.ts`: file event index.
- `src/scene/Production.tsx`: beam bounds, gated lights and CO₂ pool/shader.
- `src/components/ProductionPanel.tsx`: preset, reduced flashing, accents opt-in.
- `/production-validation.html`: development-only synthetic drop/camera harness; not a production build entry. It produces no audio output.

The sequencer's mutable state exposes section, pattern, brightness, density, speed, eight fixture gains, accent, cannon timestamp, cue ID and inferred bar/phrase. Existing director frame telemetry remains available; these diagnostics do not add text to the nightclub viewport.

## Validation and limits

51 unit tests pass, including section restraint/fixture selection, cannon cooldown, accent rate gating, low-confidence structure suppression, existing dance/laser continuity, musical false-positive tests and V3 DSP. Production build passes with the existing Three.js chunk warning. In-app browser checks covered main-scene playback, preset and listening-position changes, synthetic front/rear beam views and soft CO₂ particle rendering; no browser errors were captured in those checks. The full Playwright suite was not run for this update.

No real-track manual annotation set, long-running memory/CPU/GPU benchmark, device latency test or independent photosensitivity assessment was performed. No measured frame-rate improvement or commercial-equivalent event accuracy is claimed. The initial main-scene screenshot confirms darker production, but aesthetic judgment and real-song section tuning remain manual work. The inference still assumes four beats per estimated bar for scheduling; syncopation is handled by the existing tracker, while unusual meters/downbeats need a better confidence-aware model.

## Public references

[Pangolin Virtual Laser Jockey](https://wiki.pangolin.com/doku.php?id=beyond:virtual_laser_jockey) supports separating cue selection and timing. [Essentia rhythm tutorial](https://essentia.upf.edu/tutorial_rhythm_beatdetection.html) illustrates estimated beat events/tempo and the need to distinguish estimates from known transport. No proprietary code or Essentia runtime was added. The requested rekordbox FAQ endpoint was inaccessible during review. SoundSwitch/Light Rider concepts informed the task brief; no undocumented implementation or compatibility is claimed.
