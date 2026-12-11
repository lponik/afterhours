# Lighting, production and crowd configuration

## Ownership and configuration

- `src/production/presets.ts`: `productionDefaults`, five exposed `presetNames`, `cueFamilies`, internal palettes/settings and legacy preset compatibility.
- `src/components/ProductionPanel.tsx`: simple preset selector and reduced-flashing control. Keep internal beam/haze/palette knobs out of this UI unless requested.
- `src/production/music.ts`: causal feature tracking, tempo/confidence, section/drop interpretation and file timeline utilities.
- `src/workers/music.ts`: asynchronous uploaded-track analysis; live inputs remain causal.
- `src/audio/features.ts` and `engine.ts`: original-input analysis feed. Reuse shared analysis/buffers; do not add an FFT per effect.
- `src/production/director.ts`: persistent shared production state, music/timeline synchronization, intensity/pulse/impact, cue selection and animation clocks.
- `src/production/patterns.ts`: procedural beam targets.
- `src/production/crowd.ts`: deterministic individual dance poses.
- `src/scene/Production.tsx`: projector fixtures, instanced beam core/halo, screen shaders and other production effects.
- `src/scene/Crowd.tsx`: stable people and six instanced body-part meshes.
- `src/scene/Venue.tsx`: frame driver, camera, venue and quality/DPR.
- `src/scene/effects.tsx`: supporting visual effects.

Exposed presets: **Underground, Liquid Sky, Geometry, Terrace, Peak Time**. Each currently has eight cue variations. Default is Terrace with reduced flashing enabled. Legacy names remain internal for persisted preference migration; they are not extra selector options. Preset edits should remain data-driven and reuse the same mounted renderer.

## Music and timing contracts

All systems consume the shared director. Use beat confidence, musical state, energy, impact and anticipation rather than each effect inventing its own fixed bass threshold. Existing section/timeline inference is probabilistic. Keep graceful low-confidence behavior, hysteresis/cooldowns and distinction between causal live input and precomputed file information.

Ordinary cue variation persists for approximately 32 estimated beats, with a 20-second fallback; buildup/drop/breakdown behavior can override it. Variation is deterministic and drop-dependent. Improve phrase selection without replacing the whole formation on every kick. Changes should coordinate lasers, screens and crowd.

Use source playback time for track events and continuous integrated visual time for motion. **Do not evaluate moving geometry as total elapsed time × changing speed**: speed changes then jump the entire phase. Integrate delta × current speed. Crowd receives `director.danceBeat` so tempo estimator corrections do not jump its pose phase. Source changes preserve animation clocks; seeking should resynchronize musical events without unnecessarily recreating scene objects.

## Continuity and performance rules

Use `useFrame` and refs for continuous updates, not per-frame React state. Subscribe narrowly to Zustand and keep rapid features outside React state. Memoize resources, seed people once, reuse scratch vectors/matrices/colors and typed arrays, and dispose only on actual teardown.

Known fixes that must not regress:

1. Crowd meshes have stable part keys, capacity 310 and mutable visible counts. Count-dependent keys/constructor capacity remounted six meshes when density/quality changed.
2. Laser history is keyed by physical `fixture * 40 + beam`, not packed active indices whose meanings change with density.
3. Laser motion has an integrated persistent clock, not elapsed-time multiplication by changing speed.
4. Crowd beat phase and visual elapsed time survive source changes and tempo-estimator corrections.

Lasers currently use two instanced core/halo meshes with shared additive materials and depth writes disabled. Beam transforms still update on CPU; do not describe the system as a full GPU vertex-animation/volumetric solver. Existing screens use persistent procedural shaders. No separate dynamic light/shadow per beam, expensive volumetric ray marching or per-effect bloom pipeline should be added casually.

Respect physical fixture locations, venue depth/occlusion and attendee cameras. Keep additive overdraw/haze/bloom controlled and flashing restrained. Density/quality reductions must preserve choreography and object identity.

## Profiling and validation

Director telemetry includes average frame interval, a rolling 240-frame sample buffer and p95 frame interval, plus existing draw-call/triangle fields. Frame interval is not isolated CPU or GPU execution time. Telemetry alone does not establish a performance improvement. Quality controls/DPR exist; sustained adaptive quality and GPU timer instrumentation remain future work.

Run `npm test` and `npm run build`; continuity coverage is in `tests/visual-continuity.test.ts` and musical/production tests in `tests/production.test.ts`. Existing e2e expectations can contain historical preset names: keep them aligned with the five-option UI while retaining migration checks.

For browser acceptance, exercise file playback/live input, presets, listening positions, yaw, density, graphics quality, pause/resume and source changes. Confirm mounted identities, continuous crowd/laser motion and uninterrupted V3 audio. Use identical viewport, track, density and device for before/after average/p95, draw calls, allocation/memory and audio interruption comparisons. Run extended playback before claiming stable memory or M2-class 60 FPS. These device/soak measurements have not yet been established.

See `docs/visual-continuity-update.md` for confirmed causes and the remaining broader overhaul work. References: https://r3f.docs.pmnd.rs/advanced/pitfalls and https://r3f.docs.pmnd.rs/advanced/scaling-performance.

## Advanced production additions

Read `docs/advanced-production.md` for the latest changes. `production/sequencer.ts` owns section brightness, fixture gains, cue scheduling, the shared accent gate and CO₂ cooldown. `production/structure.ts` indexes inferred file events; those labels are estimates. Screens/lasers consume shared section contrast. The CO₂ effect is an instanced soft-edge billboard pool anchored at booth emitters. The dev-only `/production-validation.html` harness exercises drops/camera views without audio. Rhythmic accents require opt-in and are suppressed by reduced flashing. Preserve the shared gate: do not restore independent fast blinder oscillators.

Drop synchronization: confirmed drops bypass the sequencer's 20 Hz tick and section dwell. Accepted drop timestamps are shared with crowd reactions; do not drive crowd drop gestures from an independent raw detection. Drop brightness/fixture attack uses 120 ms reduced-flashing / 70 ms normal time constants while ordinary section fades remain slower. Pre-drop anticipation must not override an accepted drop. CO₂ pool counts remain bounded; plume diameter is roughly doubled, rise speed is 3.6 m/s with center height capped at 5.4 m, and opacity is 0.30 times the existing soft-edge/lifetime envelope.

Waveform drop edits: `components/DropMarkers.tsx` displays detected drops above the waveform, with hover/focus removal, pointer dragging and keyboard arrow adjustment. `production/drop-markers.ts` immutably rebuilds timeline event IDs/timestamps/structure; a user-edited drop window carries confirmed confidence. App swaps the director timeline and suppresses past events at the current playhead to avoid retriggering. Cached anticipation is invalidated by timeline identity. Edits apply to all shared production consumers and last only for the loaded analysis; they do not modify audio files or persist across reload/reanalysis.

High-energy region editing supersedes point-only UI: `production/drop-regions.ts` infers continuous ranges bounded by quiet classifications/next impact/track end and stores explicit `timeline.dropRegions`. Empty arrays mean intentionally no regions; never re-infer on render after removal. Region bodies move, edges resize, hover/focus × removes, and double-clicking empty rail adds a range. Arrow keys adjust focused body/edge by one second. Edits are duration-clamped, nonoverlapping, in-memory and shared by lighting/crowd/cannons; analysis labels are generic High energy, not numbered phrases. Starts generate impact events; region ends return file classification to non-drop behavior. `director.state.highEnergySection` exposes membership for future production modes. Inference is heuristic, not reliable ground-truth segmentation.

## Current two-envelope authority (supersedes older section/cooldown descriptions)

`docs/production-refinement.md` documents the latest production behavior. The sequencer exposes only standard/high-energy envelopes. For uploaded tracks, pass explicit region identity (or null) from edited `dropRegions`; do not override this with raw amplitude/drop events. Live input reuses existing classifier labels. Distinct region entries always fire CO₂, even within cooldown; only extra 32-beat bursts use the 16-second cooldown. Standard laser brightness/density have hard caps. Strobes follow selected half-time windows with 0.75-second minimum spacing and explicit envelopes. Fog has a capped, slowly varying baseline; residual pooled CO₂ fades over 5.5 seconds. Keep both bounded and separate, and retain existing disabled/reduced flashing options. This update did not add an analysis engine or change acoustic processing.

Current display refinement: region bodies say `DROP`; boundaries are two-pixel visible lines with expanded invisible drag hit areas. Body/edge fills are 25% opaque (75% transparent). Controlled strobe starts now require at least 2 seconds, use selected four-beat boundaries and preserve reduced/off modes; this supersedes the prior 0.75-second interval.
