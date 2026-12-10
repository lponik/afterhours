# Visual continuity update

Implemented in the existing project without changing the V3 audio engine.

Confirmed code causes addressed:
- Crowd meshes used count-dependent keys and constructor capacities. Changing density/quality recreated six meshes and their buffers. Fixed 310-person capacity, stable part keys and mutable visible counts retain identities.
- Laser motion evaluated total elapsed time multiplied by changing speed. Energy/state changes therefore jumped the motion clock. A persistent integrated motion clock now advances by delta × speed.
- Laser target history used packed active indices, which changed meaning when beam density changed. History now uses physical fixture × 40 + beam slots.
- Crowd beat coordinates jumped with estimator beat/BPM corrections and source resets. A continuous integrated dance phase is passed to the procedural pose calculation, and source changes preserve the visual clock.

Five exposed presets: Underground, Liquid Sky, Geometry, Terrace, Peak Time. Each has eight distinct procedural cues. Existing persisted presets migrate into this set. Internal legacy data remains for compatibility. Excess laser customization controls were removed. Reduced flashing remains available.

Existing centralized pre-acoustic analysis, section state machine, asynchronous file timeline, shared director, procedural screen shader, instanced crowd and two-draw-call beam core/halo are retained. Ordinary cue variation persists for 32 estimated beats (20-second fallback), with deterministic drop-dependent variation. This is not a new full ray/volumetric GPU laser engine. Beam matrices still update on CPU, with instanced GPU rendering. No new bloom dependency was introduced.

Frame telemetry now records a rolling 240-sample frame interval and p95, alongside existing average frame interval/draw-call/triangle diagnostics. These are frame pacing measurements, not separately measured CPU/GPU execution times. No sustained before/after device benchmark, hardware M2 60-FPS result, extended memory soak, or multi-song perceptual validation was performed. Those requested acceptance items remain open. No measured performance improvement is claimed.

Regression tests cover fixed capacity/history slots, five eight-cue families, source-clock continuity and independence from tempo estimator jumps. Existing audio tests remain in the suite. See work/visual-tests-verified.log and work/visual-build-verified.log locally for the final check results.

Implementation follows persistent mutation/resource guidance in [R3F pitfalls](https://r3f.docs.pmnd.rs/advanced/pitfalls) and [scaling performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance). Further requested work: shared beam shaders with per-instance attributes, angle-scattering atmospheric edges, measured adaptive quality thresholds, instrumented mount/allocation counters, long-running song/device benchmarks and before/after captured frame distributions.
