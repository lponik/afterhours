# Validation record — 10 December 2026

## Passed automated tests

`npm test`: **15/15 passed**, two test files.

The 12 pure DSP/acoustics cases check LR4 summed magnitude and phase at 44.1/48/96 kHz, crossover half-amplitude, inverse-distance pressure, known propagation time, coherent reinforcement and cancellation, mirrored boundary geometry, frequency-dependent crowd filtering, position-dependent bass, finite extreme responses, parameter bounds, venue validation and stereo channel asymmetry.

Three tests execute the actual worklet JavaScript algorithm in a minimal processor harness: stereo-linked overload protection, an unrestricted input-meter tap, and finite output/meter behavior for nonfinite input samples. This harness is supplemented by a real browser worklet render below; it is not the only DSP verification.

`npm run build`: **passed**, including strict TypeScript for source, diagnostics and test code. Vite reports a size warning for the Three.js vendor chunk (~1.14 MB uncompressed, ~317 KB gzip). It is not a failed build; further splitting/loading optimization remains possible.

## Passed actual browser audio renders

The provided browser ran `/diagnostics.html`, using native OfflineAudioContext, BiquadFilterNode, DelayNode, HRTF PannerNode, ConvolverNode and AudioWorkletNode rather than mocks. Results:

| Check | Observed result |
|---|---|
| LR4 impulse render, 44.1 kHz | Maximum absolute linear response error 1.014e−7 |
| LR4 impulse render, 48 kHz | Maximum absolute linear response error 3.187e−8 |
| Actual venue, default 60 Hz sine | Front RMS 0.08879; rear RMS 0.03080; **9.20 dB difference** |
| Worklet, constant 4.0 overload | Output sample peak **0.880000** |
| Independent stereo dry channels | +0.050 L / −0.025 R at gain .25 |

**5 passed, 0 failed.** See `dsp-validation.jpg`. These validate the implemented digital chain, not the accuracy of a real club model. The crossover check compares browser frequency responses and rendered impulse DFT values against independent complex model calculations.

## Browser interaction checks

Verified with the provided browser on desktop (1440 × 1000) and its narrow companion view:

- Application and procedural 3D venue render.
- Diagnostic playback starts an actual 44.1 kHz context; input/output RMS/peak and correlation move with signal.
- A generated three-second, 48 kHz stereo WAV loads through the file chooser, displays its decoded waveform and duration, and plays with nonzero meters. Native media decoding/context conversion occurs where the file and device rates differ.
- Pause returns to Play and meters decay to silence. Seek control changes position.
- Listening dropdown changes current coordinates/name; clicking coverage-map positions updates it too.
- A/B highlights the selected path; dry output follows the monitoring gain, with actual meter changes.
- Coverage worker produces the colored grid, updates frequency selection and retains interactive markers.
- Reset restores center position/default settings. Transfer/phase chart returns to its modeled reference state.

The browser logged React/Drei `Html` root-unmount warnings during initial 3D marker mounting. They did not prevent observed controls or audio operation, but remain a development-console cleanup item. Full browser automation should be rerun outside the restricted process environment.

## Playwright status

Six scenarios are implemented in `tests/e2e/app.spec.ts`: transport/position/analysis/cleanup, local WAV playback/seek, fake-device live constraints/stop, permission rejection, real offline crossover rendering and real venue/limiter rendering.

The attempted command was **blocked before scenario execution**: launching installed Chrome aborted with SIGABRT in the execution sandbox. This is an environment failure, not six verified product passes. Run `npm run test:e2e` outside this sandbox with installed Chrome. Fake-device tests do not validate BlackHole or physical hardware. The provided-browser checks above were completed separately.

## Still requires manual verification

1. Physical BlackHole 2ch, Ableton and FL Studio routing; clean stereo device settings; OS permissions; real device loss/reconnection.
2. Headphone listening comparisons for kick/bass definition, directional realism, fatigue, A/B balance and transition audibility. No subjective listening quality claim is made from numeric tests.
3. Long-session performance, dropout monitoring, actual round-trip latency and 60 FPS on an Apple Silicon MacBook Air. No benchmark numbers are invented.
4. Safari-specific HRTF/capture/FLAC/AIFF behavior; larger and unusually encoded files; rapid source changes during asynchronous loading.
5. Inter-sample peaks, true-peak protection and perceptual loudness matching are not implemented or claimed.

Test signals currently exercised are impulses, a 60 Hz sine, distinct 220/330 Hz stereo tones, an overload constant, phase-inverted analytical signals and the deterministic groove/noise diagnostic. Dedicated swept-sine and pink-noise export fixtures are future additions.
