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
