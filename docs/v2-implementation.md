# V2 — Immersive production update

Implemented in the existing `~/Projects/afterhours` application. V1 playback, source capture, acoustic calculations, native Web Audio processing nodes, analysis components and DAW guide are retained. No backend or external music service was added.

## What changed

The primary surface is now an attendee-height view at the actual acoustic listener coordinates. The overhead camera, title artwork, location captions, coordinate displays, 3D marker rings and HTML marker roots were removed. Position selection is outside the canvas. The compact toolbar and transport remain outside the nightclub; room settings and production settings open separately. The previous transfer/phase/spectrum/coverage workspace remains available under Room settings → Advanced diagnostics, hidden by default.

Immersion hides the toolbar, transport, panels, diagnostics, position selector and notifications. Pointer movement intentionally reveals controls for 2.5 seconds; Escape exits. Audio remains in the same AudioContext. Native fullscreen is requested when available; if the browser denies it, immersion still fills the browser window. No extra labels are inserted into the scene.

## Musical detection methodology

`production/music.ts` is pure TypeScript used by both real-time and offline paths. A 2048-point Hann-windowed radix-2 FFT extracts RMS, peak, 25–65 Hz sub, 65–180 Hz bass, 180–2500 Hz mids, high-frequency energy, positive spectral flux and spectral density. Reusable FFT arrays avoid allocating numerical buffers every frame. Feature changes feed short/long energy averages, adaptive decaying reference levels and a causal section tracker.

Onsets use an adaptive flux mean/variance threshold and a 160 ms refractory period. Weighted inter-onset interval voting estimates 70–180 BPM, with beat confidence and phase correction; it does not assume four-on-the-floor kicks. Uncertain tempo is nullable. Breakdown/build-up noise does not overwrite an established beat estimate; confidence decays without rhythmic evidence. Half/double-tempo and syncopation ambiguity remain possible.

The section heuristic recognizes intro, groove, breakdown, build-up, drop, high energy, transition and outro. A drop requires established prior activity, at least 1.8 seconds of suppressed low frequencies, a strong onset near a bass restoration, sufficient returning overall energy and at least 280 ms of sustained confirmation. A 12-second cooldown and minimum 2.5-second ordinary section duration limit false and erratic transitions. Drop confidence includes preceding gap duration and spectral density. There is no timer that invents musical events. Elapsed time is used for idle atmospheric motion and musical-state dwell constraints, never as a substitute for audio evidence.

The live path polls the original input waveform at approximately 25 Hz on the control thread. A separate analyser supplies a sample-rate-dependent window large enough for the analysis interval. Waveform interpolation produces a 22.05 kHz feature input; this lightweight visual-analysis conversion is approximate and does not touch the audible signal. No audio delay was added for visual analysis. Causal drop confirmation means a visual response can lag the actual onset by roughly 0.3–0.5 seconds.

For files up to 200 MiB, the existing AudioContext decoder produces an AudioBuffer once, a native OfflineAudioContext downmixes/resamples it for analysis, and a worker builds 25 Hz feature/section snapshots and a waveform. Playback itself remains blob-backed media playback. The worker transfers its mono buffer rather than duplicating it. Larger/unsupported files use causal analysis; pre-analysis never blocks playback. Decoding/resampling is asynchronous browser work, while FFT/event calculations run in the worker. Stereo anti-phase material can weaken the mono structural analysis even though stereo playback remains intact.

The director samples the timeline using `media.currentTime`, with binary search and beat-phase interpolation. Seeking and looping reset causal history and resynchronize the file timeline. Seeking into an existing drop suppresses replay of that impact; subsequent drops remain eligible. Upcoming events can build anticipation only when an actual precomputed file timeline exists. Live input never reads future data. Source revisions discard stale worker results.

## Central production director

`production/director.ts` owns a shared mutable visual snapshot: musical section, energy, tempo confidence, phase, pulse, tension, impact envelope, anticipation, scene, palette and sequence. One conductor updates it before other scene callbacks. Visual systems read this snapshot; React does not receive frame-by-frame music updates. Scene transitions have smoothing, including longer intensity envelopes and crossfaded LED programs in reduced-flashing mode.

Scenes include atmospheric intro, minimal groove, high-energy groove, breakdown, focused build-up, pre-drop anticipation, drop impact, transition and ambient outro. Four deterministic drop sequences choose different laser formations, screen programs and effect combinations. Rest periods reduce the production instead of keeping every fixture at maximum output.

## Lasers and presets

Eight physically housed fixtures have stage/overhead group controls. Shared instanced cylinder meshes form sharp cores and broad, low-opacity haze halos. Fixed-capacity buffers and reusable transform objects avoid allocating beam geometry every frame. Beam destinations blend between programs; count, width, spread, motion and composition change independently of brightness.

Seventeen programs: wide fan, narrow fan, horizontal scan, vertical scan, tunnel, cone, crisscross, grid, liquid sky, ceiling sweep, layered sheets, rotating fan, alternating bursts, symmetrical, expanding burst, converging and wave scan. Targets remain overhead in the model. These are visual simulations, not real laser-safety calculations.

Eight presets: Underground Green, Warehouse Techno, Miami Terrace, Festival Production, Minimal Deep House, Cyber, Monochrome and Custom. Presets vary pattern, palette, movement rate, fixture density, intensity, screen program and scene motion. The panel exposes laser intensity/density/count/thickness, motion, sensitivity, drop expansion, transition duration, haze, bloom, palette and fixture groups. Preferences persist locally through Zustand storage. Custom palettes currently mean a selectable monochrome color plus preset/ice/ember palette choices, not a full multi-color editor.

## Lighting, screens and effects

The stage has 12 moving-head housings and animated beam cones, grouped color washes, overhead trusses, booth detailing, LED strip accents and a row of blinder-style fixtures. Groups chase and alternate; they do not all flash together on every beat. Moving-head cones are perceptual lighting geometry; two grouped point washes illuminate surfaces. This MVP does not implement a shadow-casting spotlight for every fixture.

A large LED wall, two vertical panels and a booth fascia share an original GPU shader. Six program families cover geometric tunnels, folded/fractal forms, radial rings, perspective grids, kaleidoscopes and liquid waves. Complexity changes ring/spoke/grid density; energy, beat probability, tension and impact influence motion and level. Programs crossfade and colors interpolate. Screens can be disabled or customized independently while sharing director timing/palette.

Medium/high graphics use a real Three.js UnrealBloomPass and output conversion; Low omits post-processing. Fog and additive beam halos approximate atmospheric scattering. They are not a volumetric fluid or physically calibrated haze solver. Reusable, fixed-capacity fog/CO2-like puffs and stage backlight accents appear on selected confident drop sequences. No new particles are created per frame.

Reduced flashing is enabled by default, with strobe accents separately disabled. Reduced mode suppresses rapid strobe modulation, softens light pulses/impact envelopes and extends screen transitions. It is not a medical guarantee; lasers, patterned screens and moving lights can still affect photosensitive users.

## Crowd

The original two-piece crowd is extended to six instanced parts: torso, head, two arms and two legs. Each person has deterministic height, body width, clothing, skin, phase, style and reaction delay. Motions include idle/sway, nods, stepping, casual/energetic dance, build-up anticipation, raised arms and brief drop jumps. Only selected styles jump; others raise arms or increase movement, staggered by up to 650 ms. Initial reactions decay into ordinary/high-energy dancing rather than jumping indefinitely on every kick. Clearances around listening positions keep faces out of the camera.

## Exact audio changes and baseline

The default club-only compensation is **+1.5 dB**, adjustable from **0 to +3 dB**, smoothed using the existing 25 ms gain scheduling. It multiplies the club monitoring bus after the acoustic graph and before shared output gain/limiter. Dry gain is unchanged. Every listening position gets the same scalar, so relative levels, cancellation, reinforcement and phase remain intact. No EQ, crossover, propagation, directivity, reflection, convolution-tail, HRTF, drive or limiter algorithm was redesigned. No automatic per-position normalization was enabled. The legacy model-match option remains dormant by default and is not surfaced in V2.

Investigation found single custom distance attenuation with Panner rolloff zero, unnormalized convolution, and deliberate 1/r pressure loss. The substantial dry/club difference is primarily that modeling choice, not an accidental duplicate attenuation. Therefore +1.5 dB is deliberately a small improvement, not a loudness match. No clarity EQ was added without measured justification.

`docs/v1-baseline.json` captures complex responses at all eight positions and ten frequencies before V2 audio changes, plus a SHA-256 hash of the actual source-graph builder. Tests require exact response equality and an unchanged builder hash. Real browser renders retain the 9.20 dB front/rear 60 Hz difference; the new compensation measures +1.500 dB at the monitoring stage. The tested steady compensated output peak was 0.00193, below limiter threshold. This one conservative test is not a claim that arbitrary material never engages protection.

Other audio-adapter changes are an independent feature-analysis tap/timer, source-analysis reset/cleanup and worker lifecycle management. Audible source routing is retained. No musical analysis runs in the AudioWorklet sample loop.

## Performance and verification

- 30 Vitest cases pass: 15 existing DSP/acoustics/worklet tests and 15 production/regression cases.
- Production tests cover steady kicks, syncopated patterns, compressed/quiet/scaled inputs, sudden level jumps, false single-kick restores, structured breakdown/build/drop, actual PCM FFT analysis, tempo continuity at the test drop, shared scene changes, varied crowd reactions, preset differences, finite overhead beam paths, timeline seek/loop behavior and V1 response preservation.
- Strict TypeScript and production build pass. The Three.js vendor chunk remains about 1.11 MB / 310 KB gzip, with Vite's advisory size warning.
- Seven actual browser diagnostic checks pass, including both sample-rate crossover renders, the real venue graph, worklet overload protection, stereo preservation, fixed compensation and worker analysis. The original 32-second PCM fixture produces 800 analysis frames and one drop at 20.36 seconds.
- Browser UI checks verified file upload/timeline status, audible-path meters, saved preset reload, position selection, optional diagnostics, overlay-free immersion and playback continuing after Escape. No console warnings/errors appeared in the final inspected scene.
- A desktop-view preview timing sample was about 16.8 ms/frame. This is a short local observation, not a sustained MacBook Air benchmark or proof of dropout-free rendering. Developer diagnostics now expose a two-second average and draw-call/triangle counters.
- The six Playwright scenarios were updated and attempted; installed Chrome again aborted before execution under the process sandbox. They remain unverified by that runner, rather than being reported as passes.

Crowd parts and laser beams are instanced, geometry/materials are retained, crowd updates are capped at 24/40 Hz, musical analysis is bounded, timeline drop indexes are cached, and graphics settings change rendering without touching the acoustic graph. Low uses fewer people/fixtures/beams, lower DPR and no bloom; High increases counts and resolution. No dynamic shadow maps are used; that is an explicit performance/visual trade-off.

## Remaining limitations and ranked next steps

1. Validate against user music across house, UKG, techno, DnB and deep/minimal styles; tune heuristic thresholds and tempo confidence with labeled examples. No trained section model or broad genre-accuracy claim is made. A quiet intro followed by a first strong section may intentionally not classify as a drop without prior groove evidence.
2. Run sustained Apple Silicon profiling with physical BlackHole/Ableton/FL Studio input. Reconfirm OS permissions, clean stereo capture, latency and dropouts in the target browser. Fake-device/physical live-input checks were not completed here.
3. Improve anti-phase-resistant stereo musical analysis, streaming/chunked pre-analysis for long tracks, beat tracking during tempo changes and native HRTF/headphone listening validation.
4. Add measured light/stage composition presets, richer multi-color Custom editing, screen asset-independent shader families, spotlight pools and optional shadow quality. Current effects are original stylized approximations.
5. Expand venue configuration/selection beyond the single existing terrace; the selector retains the current venue rather than inventing additional acoustically validated spaces.
