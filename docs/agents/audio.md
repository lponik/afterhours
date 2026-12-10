# Audio configuration and development

## Current signal path

Original stereo file/live source → independent input/music analysis → input gain and shared −6 dB headroom → V3 four-path binaural convolution and fixed venue gain → club/dry blend → bypassed internal correction stage → monitoring volume → linked sample-peak protection → output.

The V2 renderer remains a legacy comparison option. Its real-time graph/gain is not automatically matched to V3. Analysis for lighting comes from the original input, before acoustic coloration. Keep stereo input intact, including on the dry branch. Do not add a second HRTF, generic room reverb, widening or bass reinforcement after V3 responses.

The internal `headphones.ts` helper remains for development/tests; profile controls were deliberately removed at the user's request. No profile setup is required.

## Configuration map

- `src/venues/terrace.ts`: `Settings`, `defaults`, `venue.speakers`, `venue.positions`, `materials`. Coordinates are meters: +x right, +y up, −z front. Match visible speakers/positions to acoustic geometry.
- `src/venues/acoustic-v3.ts`: `acousticV3`, finite image-source paths, material absorption, common sub alignment and open-space decay. Generic PA defaults include 90 Hz crossover, 25 Hz subsonic filtering and 90° × 60° nominal coverage; these are assumptions, not measured manufacturer transfer data.
- `src/audio/engine.ts`: source lifecycle, `configure`, legacy routing, gains, meters and V3 controller integration.
- `src/audio/brir/controller.ts`: request/cache keys, prepared asset loading, worker lifecycle, convolution graph transitions and fixed calibration.
- `src/audio/brir/generator.ts`: complex-pressure propagation, measured directional ear responses, coherent sources, direct/early/late components and matrix generation.
- `src/audio/brir/hrtf.ts`, `format.ts`, `fft.ts`: HRTF adapter, binary formats/native buffers and FFT primitives.
- `src/workers/brir.ts`: custom-response generation off the main/audio threads.

Default controls include full V3, center position, 0 dB club/sub trim, 90 Hz crossover, full club blend and −22 dB monitoring volume. Read actual defaults for exact current values. `crowd`, `absorption`, `reflections`, `reverb`, `sub`, `crossover`, `yaw` and `stereoSubs` participate in response keys; gain-only controls should not trigger acoustic regeneration. Component isolation also changes the response.

## Matrix, data and calibration contracts

Channels are **LL, LR, RL, RR**:

```text
Left ear  = left input * LL + right input * RL
Right ear = left input * LR + right input * RR
```

Native convolver normalization must remain disabled. AHIR binaries store the four planar Float32 paths with an explicit rate/header. Prepared rates are 44.1/48/96 kHz; reject unsupported rates visibly. Keep phase, polarity, propagation delay and measured ear order intact. Sum coherent sub pressure before magnitude; do not independently normalize ears, sources or listening positions.

One fixed gain per sample rate is calibrated at center using independent-stereo pink-reference power. It applies across positions, retaining coverage differences. Optional reference matching affects dry bypass rather than normalizing the club. The protector is sample-peak protection, not certified intersample true-peak limiting. Dry/club mixtures can comb because club includes propagation delay.

MIT KEMAR is measured HRTF data with a common diffuse-field reference preparation; the venue/PA response is simulated. Preserve source hashes, license/citation, ITDs and processing provenance in `public/acoustics/`. Do not silently replace it with unrelated room measurements or assume an external dataset's redistribution rights.

## Responsiveness contracts

Recent latency work reuses the worker, bounded electrical-filter caches and measured HRTF spectra, precomputes material spectra per generation, preloads default positions in parallel and debounces dispatch by 40 ms. Once prepared, switches use approximately 35 ms warm-up plus a 75 ms crossfade (and a small scheduling margin). This is not a guaranteed device-level latency.

Keep stale-response ID checks, cancellation, error propagation and disposal correct when reusing workers. Do not terminate/recreate the worker on every ordinary successful request or slider tick. Keep caches bounded, include all relevant settings in keys and never mutate cached spectra. New uncached configurations still require generation: previous warm numerical requests measured about 0.8 s, while cold work can take several seconds. Do not promise all changes are instantaneous. Benchmark identical rate/settings/load before claiming improvements.

## Regeneration and validation

```sh
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements-acoustics.txt
npm run acoustics:hrtf
npm run acoustics:generate
npm run acoustics:sources
npm run acoustics:analyze
```

HRTF preparation downloads the documented SOFA source if absent. Ordinary app use does not need Python. Regenerate prepared assets/manifest when acoustic geometry/model/HRTFs/defaults change; partial rate generation must preserve other manifest rates. Regenerate native captures before analysis after changing IRs. See `docs/v3-listening-procedure.md` and `/v3-validation.html` for the capture procedure.

Relevant tests: `tests/brir.test.ts`, `model.test.ts`, `worklet.test.ts`, historical acoustic regression in `production.test.ts`, native V3 diagnostics and Playwright. Verify all four paths, component reconstruction, coherent cancellation, finite samples, sample rates, reference calibration, fast superseded controls and no source restart. Do not infer perceived externalization, mixing accuracy, hardware latency or dropout endurance from numerical agreement alone.

Detailed references: `docs/v3-technical-report.md`, `v3-research-and-licensing.md`, `v3-audit-and-design.md`. These describe the original V3 implementation; controller/generator source supersedes older timing/cache descriptions.
