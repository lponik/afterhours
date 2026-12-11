# Production energy and atmosphere refinement

The existing edited file `dropRegions` are now authoritative. An explicit empty region list means standard production throughout; raw impacts cannot unlock high-energy production. Live/diagnostic input uses the existing high-energy/drop classifier labels, with no new analysis engine. Acoustic generation, waveform analysis, geometry, five palettes/preset families and crowd pose math are unchanged by this update.

## Two envelopes

`CueSequencer.state.section` is now only `standard` or `high-energy`. In standard mode laser brightness is capped at 0.14, density at 0.22 and individual fixture gain at 0.45. Patterns activate one or two projectors at a time, with slower motion. Full production is allowed only inside an authoritative high-energy region. Region entry bypasses the slow cue evaluation interval. High mode varies brightness/density/movement and fixture combinations over musical time; full activation is an entry accent rather than a constant setting. The standard cap applies immediately on exit so the previous bright response cannot linger outside a label.

Eight internal fixture strategies combine existing patterns with side alternation, chases, symmetry, isolated projectors, stage/overhead groups and lighting-heavy sequences. Pattern families and five user-facing presets remain the same. Normal cue selection still avoids immediately repeating a family member and waits for confident bar boundaries after a variable duration. A brief end-of-cycle contraction/blackout uses the shared production envelope, not per-frame randomness.

## Accents and cannons

Strobes require existing opt-in, are disabled in reduced-flashing mode, follow selected half-time pulses and have multi-bar inactive periods. Accent starts have a minimum 0.75-second spacing and an explicit 50 ms attack, 80 ms hold and exponential decay. Blinder color is neutral white; no separate fast oscillator was restored. The generated accent gate allows no more than two starts per rolling second. This is not an independent photosensitivity certification of the full viewport's moving imagery.

Each distinct region identity fires CO₂ on entry, regardless of the previous burst cooldown. Repeated updates of that same region do not refire. Additional bursts require a meaningful 32-beat boundary and more than 16 seconds since the previous burst. Emission is never initiated in standard mode. Sequences alternate between simultaneous, alternating-side and staggered projectors. Existing pooled billboard geometry/materials are reused; quality budgets stay at 32/64/96 particles. Vapor rises, expands and remains as decaying residual material for up to 5.5 seconds, including a short fade after section exit. A new burst replaces the pool rather than accumulating unlimited smoke.

## Atmosphere

The existing world-space exponential distance fog now has a persistent low-density baseline, a slow ±0.0012 modulation and a hard 0.027 density cap. This retains architectural depth without adding particle layers, fluid simulation, ray marching or a new postprocessing pass. Haze and temporary CO₂ remain separate. Beam core/halo and screens continue using existing geometry/shaders and shared production intensity.

## Validation

63 unit tests pass and the TypeScript/Vite production build passes with the existing Three.js chunk-size warning. New tests verify edited labels override raw drop detections, adjacent region entries bypass cooldown, duplicate region updates do not refire, exiting a region clamps intensity, and sustained regions vary fixture masks and permit extra bursts. Existing shared flash-gate, region-editing, musical false-positive, continuity and DSP tests also pass.

In-app browser checks exercised main-scene diagnostic playback and the synthetic standard/high-energy rendering harness. The scene and soft particle shader rendered; no browser errors were captured in those checks. Preview images are examples, not controlled before/after benchmarks. No measured GPU/CPU cost comparison, full-song soak, real-track annotation evaluation or combined-viewport flash audit was performed. Do not claim those acceptance items are established.

Configuration is internal in `src/production/sequencer.ts`, `src/scene/Production.tsx` and the fog update in `src/scene/Venue.tsx`. No new product controls or dependencies were added. This report supersedes the older eight-production-state and drop-only cannon descriptions in earlier reports.
