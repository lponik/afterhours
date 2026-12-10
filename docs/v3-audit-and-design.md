# V3 pre-implementation audit and design

## Existing chain (V2)

Blob media source / selected clean device → gain → parallel dry bus and per-source graph. Mains use cascaded Butterworth high-passes, subs matching low-passes plus a 28 Hz high-pass. Every direct/image path has distance gain, delay and low-pass color. Mains/reflections have independent browser HRTF nodes. All sub paths sum to one mono bus and use a single frontal HRTF. An independent mono-fed stereo statistical convolution tail begins at 120 ms. Optional nonlinear drive precedes a 180 ms graph crossfade, wet trim, shared output gain and linked sample limiter. Input FFT/music features are independent of acoustic processing but currently follow input gain. No native VST3/AU engine exists.

## Deficiencies identified

- Collapsed sub direction discards individual low-frequency interaural arrival differences.
- Main directivity is a broad low-pass cutoff, with a crowd-wide HF reduction even for the direct path; these are plausible sources of excessive muffling.
- Material handling uses a low-band scalar and a cutoff rather than a band-dependent reflection spectrum.
- Infinite-plane images have no finite-surface visibility check.
- Late energy is not derived from source energy, material decay or open-surface escape.
- Many real-time nodes do work that can be baked into linear responses. The independent tail and spatial paths complicate reproducible diagnostics.
- Small +1.5 dB trim is not reference calibration. Existing distance loss is applied only once; do not 'fix' it with per-position normalization.
- No headphone correction importer, controlled matrix channel test, component impulse export or numerical convolution comparison exists.

## Replacement chosen before implementation

Retain source management, input-independent visual features, venue/position data, meters/limiter and V2 scene. Keep the V2 source graph as an explicitly labeled legacy comparison branch. Default V3 uses one prepared four-channel native ConvolverNode with normalization disabled. Matrix channel order is tested with isolated impulses, not assumed. Offline/worker preparation bakes PA response, LR4 crossover, driver delay, propagation, finite-boundary reflections and a restrained multiband late response into four stereo-input/ear-output responses. Each source's binaural contribution, including subs, retains its own timing before matrix summation. No extra PA EQ, PannerNode, generic reverb or bass enhancement follows a V3 BRIR.

Use a measured, licensed, single-subject/dummy-head HRTF adapter; audit SOFA metadata before bundling. SONICOM is evaluated, but unresolved redistribution language will not be silently treated as permission. A documented alternative measured dataset can be used. Preserve measured ITDs while removing only a shared measurement distance/time reference. Never average subjects or normalize directions individually.

Prepare defaults for all eight positions at 44.1/48/96 kHz; regenerate changed acoustics/orientation off the audio thread and cache a bounded number of states. Warm a new convolver from the existing source before crossfading outputs. Hold current audio during preparation and cancel stale requests; never restart playback or sweep delay taps. Prefer a fixed shared venue gain derived at the center reference from standardized noise; keep position differences. Optional headphone PEQ is a separate, smoothly switched post-binaural stage with validated imports and conservative preamp handling. Main UI changes are limited to correction and useful monitor switches; diagnostics stay optional/offline.

Validation will compare individual matrix paths against direct numerical convolution, test sample rates and transitions, export inspectable direct/early/late/main/sub responses, and retain a repeatable gain-matched V2/V3 comparison. Perceptual superiority and physical monitoring accuracy are not inferred from passing math tests.
