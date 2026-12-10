# Afterhours V3 technical report

V3 replaces the default V2 spatial graph with a four-path, measured-HRTF binaural convolution engine. Palma Terrace remains a fictional, semi-open venue. The result is a **hybrid simulation**, not a measured nightclub or a calibrated prediction of a named PA. V2 rendering remains available for historical comparison. The source audit and replacement decision were recorded before implementation in [v3-audit-and-design.md](v3-audit-and-design.md).

## Previous and current architecture

V2 used source delays, cascaded crossover filters, low-pass approximations of directivity/material losses, browser HRTF panners and an independent stereo reverberation tail. Subs were collapsed through one frontal HRTF. Its +1.5 dB trim was not a noise-reference calibration. Main weaknesses were collapsed sub direction, excessively broad HF attenuation, infinite reflection planes and many live nodes for static linear propagation.

V3 routes original stereo input to independent visual/music analysis **before** monitoring gain. Playback and clean DAW capture retain the existing source management. The audio branch is:

`source → input gain / shared −6 dB headroom → four-channel convolver (normalize=false) → fixed venue calibration → club/dry blend → optional shared stereo headphone PEQ → output volume → existing linked sample-peak protection → headphones`

The dry bus shares input headroom, headphone correction and output protection. It remains stereo. Reference-noise matching optionally attenuates/amplifies **dry** for position A/B; club positions are never individually normalized. Intermediate dry/club blends can comb because the club response contains propagation delay; evaluate at full club. V3 has no second HRTF, reverb, widener, drive or bass enhancer after the BRIR. The legacy renderer remains explicitly labeled unmatched.

The matrix is `Lout = Lin*hLL + Rin*hRL`, `Rout = Lin*hLR + Rin*hRR`. AHIR v1 stores four planar Float32 channels in **LL, LR, RL, RR** order after four little-endian uint32 fields: magic 0x52494841, version=1, sample rate, samples/channel. Native Web Audio four-channel convolution implements the matrix. Isolated channel impulses verify order rather than assuming it from stereo buffer conventions. Prepared assets use exact context rates: 44100, 48000, 96000 Hz. Unsupported rates produce an explicit error.

## Acoustic preparation and mathematical assumptions

`src/venues/acoustic-v3.ts` imports the same speaker coordinates, positions, surfaces and materials used by V2. The 18 × 28 × 6 m terrace has an open roof/rear and finite 4 m walls. All eight listening positions have distinct prepared responses at all three rates. Existing scene, production and music-worker files remain byte-identical to V2 (11 hashes in `v2-visual-regression.json`). GUI changes are limited to monitor settings and optional diagnostics outside the viewport. Headphone profile controls were removed at the user’s request.

For each source/path, the generator multiplies a complex loudspeaker/crossover transfer, pressure gain proportional to 1/r (clamped at 1 m), path-dependent absorption/directivity, the directional measured ear response and `exp(−j2πfτ)`. Complex contributions are summed **before** taking magnitude. Each sub has its own direction, propagation time, gain, polarity and source delay; mono bass is fed with 0.5 from each input. Stereo sub routing is optional. The same fixed alignment delay is applied to subs based on mean main/sub distances at center; positions retain their actual interference. This is reference alignment, not proof of optimum alignment at every point.

The generic PA uses LR4 low/high-pass crossovers (90 Hz default, adjustable), a common 25 Hz high-pass and 18 kHz main roll-off. Its nominal 90° × 60° coverage narrows with frequency using a pressure directivity approximation. Driver delay defaults to zero. These are configurable engineering assumptions, **not measured driver phase, manufacturer balloon data or a reproduction of Funktion-One/L-Acoustics**. No fabricated cabinet resonances or sub boost are added. Existing source position/delay/polarity data support alternative layouts; no unvalidated cardioid preset was added.

Early reflections use first-order images and selected floor/wall second-order paths. Every specular hit must lie on the finite surface; roof/rear escape creates no sealed-room reflections. Reflection pressure multiplies sqrt(1−absorption(f)), with log-frequency material interpolation. Crowd HF loss depends modestly on path/height rather than blanketing every direct arrival.

A deterministic six-direction-per-input diffuse tail uses distinct measured directions and low/mid/high decay. Open-surface escape, material area and crowd absorption determine an Eyring-style survival/mean-free-path estimate. Default decay parameters are approximately 0.341/0.303/0.271 s; this is an open-space statistical estimate, not measured RT60. Tail starts at 85 ms, is high-passed at 180 Hz, and has one documented shared energy target. It does not synthesize enclosed LF room modes. Direct/early/late and mains/subs can be isolated; components and individual direct source responses are exported for inspection.

## Measured HRTF provenance and reference target

Selected data: [MIT KEMAR normal pinna SOFA](https://sofacoustics.org/data/database/mit/mit_kemar_normal_pinna.sofa), 710 directions, two ears, 512 native samples at 44.1 kHz. Gardner & Martin (1995), *HRTF measurements of a KEMAR*, JASA 97, 3907–3908. SOFA conversion credit: Piotr Majdak and Michael Mihocic, Acoustics Research Institute, OeAW. Exact source hash, license and preparation metadata are bundled in `public/acoustics/hrtf-provenance.json` and `HRTF-LICENSE.txt`.

The [MIT resource](https://sound.media.mit.edu/resources/KEMAR.html) permits unrestricted use with requested citation. Its [FAQ](https://sound.media.mit.edu/resources/KEMAR/KEMAR-FAQ.txt) explains ear symmetry reconstruction, retained ITD and the measurement loudspeaker/canal coloration in full raw HRIRs. The first raw-data diagnostic revealed strong LF roll-off/HF emphasis. Following the FAQ's common diffuse-field power-reference approach, preparation calculates a solid-angle-weighted two-ear **power** mean, smooths 1/6 octave and constructs one common minimum-phase inverse. It never averages complex directional HRIRs or subjects. The same filter acts on every ear/direction, preserving their relative transfers. Limits are +36/−24 dB, frozen outside 20–18000 Hz; the long reference FIR is 8192 samples plus a shared 32-sample guard at 44.1 kHz. Target-fit error over 25–18000 Hz is 0.00052 dB before finite-rate conversion. This fit measures filter construction, not measurement accuracy.

A shared 20-sample lead-in is removed, leaving a guard around native onsets. Polyphase Kaiser resampling includes original/new-rate transfer gain correction and a common 0.726 ms guard so interpolation support is retained. Final fixed center calibration differs by under 0.02 dB across rates. HRF2 stores native-rate directional responses and the common reference filter. No runtime measurement EQ is stacked after binaural rendering.

Limitations: one generic dummy head, symmetric-ear reconstruction, nearest measured direction, elevations only −40° to +90°, no near-field HRTF interpolation, historical LF SNR/angular variation below 100 Hz. Equalization removes common measurement coloration; it cannot create missing LF measurement information or personalized externalization.

## Headphone profiles omitted

The user requested that headphone profiles be left out. There is no headphone profile selector, import button or bundled profile. The default monitor path stays at unity through the bypassed correction stage. An internal, numerically validated PEQ helper remains available for future development and native regression checks; it is not a required setup step or an exposed product feature. The measured-HRTF common diffuse-field preparation is part of the binaural data reference, not a headphone-specific profile.

## Gain, transitions and protection

One scalar per sample rate makes the center response's independent-stereo 30–16000 Hz pink-spectrum power equal unity dry power. At 48 kHz gain is about +18.80 dB, compensating physical distance/filter attenuation; all positions share it. Position levels range approximately −3.74 to +4.54 dB versus center. No music-dependent normalization or makeup compression is added. Shared −6 dB processing headroom and default −22 dB monitoring volume precede output protection. The existing linked sample-peak protector is retained; it is not a certified intersample true-peak limiter.

Eight default responses preload; custom states prepare in a worker. A bounded 12-state cache retains buffers. Stale worker requests are terminated. Current audio continues during preparation. A new convolver receives the existing source silently for 160 ms and then crossfades over 240 ms, with old nodes removed. Source playback is not restarted and delays are not swept. Linear crossfades can still produce temporary cancellation for opposing phase responses; the warm interval is shorter than the full tail. These numerical transition tests do not guarantee subjective inaudibility on every track/device.

## Validation and measured performance

Final automated results: **43/43 unit tests**, strict TypeScript/Vite production build, **8/8 actual native browser offline checks**. Matrix channel tests cover 44.1/48/96 kHz. Full native response capture versus exported BRIR: maximum sample error 3.7253e−9. Native long convolution versus independent short time-domain matrix: 8.20e−10. Independent SciPy direct versus FFT matrix: 1.98e−15. Co-located sources double amplitude; polarity inversion cancels coherently. Tests also check component reconstruction, image-path timing, material/crowd/open-space decay, rate calibration, orientation and invalid EQ imports.

Native sustained-bass parallel-position transition: peak 0.07950 and maximum adjacent sample step 0.000588, finite output with no source restart. Actual PEQ/bypass render remains finite and bounded. Browser integration verified default playback, cache switching to rear, changed-orientation worker preparation (~1668 ms observed), the internal correction helper before its product controls were removed. Visual production code was hash-verified; no new viewport overlays were introduced.

`v3-diagnostics/report.json` holds raw measured timing and levels; `sources/manifest.json` holds per-source preparation metadata. Current 48 kHz position preparation took about 2.05–5.19 s under development load. A separate eight-source preparation run took 8.86 s wall / 8.26 s user time; end-process RSS was ~197 MiB. `/usr/bin/time -l` was denied its kernel clock/peak-memory query, so RSS is a point sample, **not peak memory**. Eight default float buffers occupy ~5.65 MiB at 44.1 kHz, ~6.15 MiB at 48 kHz, ~12.30 MiB at 96 kHz, excluding browser convolver internals and HRTFs.

Native offline routing wall times were 14.1/3.9/0.6 ms at 44.1/48/96 kHz; long matrix validation 180.1 ms includes independent reference work; legacy capture 1058.9 ms. These are offline task timings, **not real-time CPU measurements**. Native impulse tests show zero additional offline sample offset beyond the provided IR; physical propagation remains. Hardware input/output buffers, AudioContext scheduling and device round-trip latency are not measured. Real-time CPU/dropout endurance and subjective headphone listening require the manual procedure below.

Playwright was attempted: all seven scenarios stopped at Chrome launch (SIGABRT), before application assertions. They are not counted as passing integration tests. The in-app native browser provided the executed audio checks instead. The production build retains a Three.js chunk-size warning.

## Listening assets and manual validation

See [v3-listening-procedure.md](v3-listening-procedure.md). `v3-diagnostics/` contains independent input fixtures (groove, pink, white, sweep, 60 Hz, split stereo), center four-channel IR WAVs, plots, and five-condition listening exports. `groove/pink/sweep-{condition}.wav` use one fixed pink reference per condition. `audition-groove-{condition}.wav` additionally apply static down-only gains to equal active-program RMS across dry/V2/direct/direct+early/full; this is not LUFS matching or continuous normalization. Both ears share a gain. Four-times oversampled peak estimates are recorded, not claimed as certified true peak.

No commercial-product shootout, real-club measurement or expert listening panel was performed. Kick impact, vocal intelligibility, externalization, fatigue and mixing decision reliability remain perceptual acceptance work. A synthetic groove cannot establish those outcomes.

## Extensibility and remaining work

Measured BRIRs can replace AHIR assets if channel order, exact rate, provenance and calibration are supplied; no public arbitrary-BRIR importer is exposed yet. The SOFA preparation adapter supports compatible 710-direction-style spherical HRIR data with zero Data.Delay; nonzero delay is rejected instead of discarded. It is not a universal SOFA convention converter. Loudspeaker transfer/directivity measurements can replace the generator's transfer calculation without changing playback. Personalized HRTFs need verified coordinate/delay/reference handling and regenerated assets.

Not implemented: measured PA balloon/driver transfer data, measured venue BRIRs, personalized head tracking, full ray tracing/diffraction/wave solving, real-time moving-listener interpolation, certified SPL/true-peak calibration, VST3/AU plugin, hardware loopback latency/dropout benchmarking. The browser DAW workflow still uses an explicitly selected clean stereo loopback input. Next priorities are independent listening with target-compatible headphone correction, measured loudspeaker/venue data, a rate/target/delay-aware BRIR importer and instrumented long-running hardware tests.
