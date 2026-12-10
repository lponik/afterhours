# Afterhours V3 — Binaural Listening Room

A working local React / TypeScript application for listening through a fictional nightclub PA. Palma Terrace is an original semi-open venue inspired by Miami underground nightlife, not a measured recreation of any existing club. All audio stays on your computer. No backend, accounts, telemetry, or paid APIs.

![V2 immersion preview](docs/v2-immersion-preview.jpg)

## V3 audio update

The default engine uses native four-path stereo-to-binaural convolution, measured MIT KEMAR HRTFs with a documented common diffuse-field reference, coherent individual subs, finite early reflections and a restrained multiband tail. Eight positions are prepared at 44.1/48/96 kHz. Changed acoustics prepare in a worker. Headphone profile controls are omitted at the user’s request. V2 scene/production code is preserved, with analysis taken from the original input.

**43 unit tests and 8 native browser audio checks passed**, with a passing strict production build. Playwright remains blocked at Chrome launch (SIGABRT); hardware latency, endurance and subjective monitoring accuracy have not been established. This is a hybrid simulated venue, not measured nightclub/PA reproduction.

- [V3 technical report](docs/v3-technical-report.md)
- [Research and data licensing](docs/v3-research-and-licensing.md)
- [Gain-matched listening and reproduction procedure](docs/v3-listening-procedure.md)
- [Raw numerical report](docs/v3-diagnostics/report.json)

Open `/v3-validation.html` for actual native four-path convolution, correction and transition checks. Prepared assets are included: Python is needed only to regenerate or analyze them. The historical V1/V2 implementation descriptions below are retained for context and do not describe the default V3 path. V2 details remain in [its implementation report](docs/v2-implementation.md).

## Run

Use **Node.js 22 LTS or newer**, npm, and a current desktop Chrome or Safari with WebGL2 and AudioWorklet support. Chrome is the primary development target. The source also builds under the available Node 20.11; Drei's camera-controls dependency declares Node 22, so Node 22 is recommended for installation.

```sh
cd /Users/loganponik/Projects/afterhours
npm install
npm run dev
```

Open the printed localhost URL, normally http://127.0.0.1:5173. Choose a local file, then press Play. Play without a file starts the original diagnostic groove. Start with headphones at a low physical volume. The monitoring control starts at −22 dB. Select positions with the external listening dropdown. A/B switches between the separate stereo dry path and the club path. Club balance blends those paths; propagation delay can cause comb filtering at intermediate blends, so use full club for acoustic evaluation.

```sh
npm test                 # deterministic mathematical DSP / acoustics tests
npm run build            # strict TypeScript and production Vite build
npm run test:e2e         # Playwright; installed Chrome required
```

`diagnostics.html` is included in development and the production build. Open `/diagnostics.html` and click **Run real audio tests** for actual OfflineAudioContext renders. These tests produce no physical output and request no microphone access.

## Implemented

- Stereo local file playback using blob URLs and HTMLMediaElement, play/pause, seek, loop, duration, drag/drop, waveform decoding for files below 100 MiB. WAV and MP3 work where the browser decoder supports them; FLAC/AIFF are browser dependent. Larger tracks stream from the local blob without full waveform decoding.
- Device enumeration, refresh, stereo capture requests, music-oriented constraints, actual capture-settings checks, permission errors, device-change handling, and stream stop/cleanup.
- Two stereo-routed mains, four coherent subs and configurable optional rear fills; LR4 crossover; subsonic roll-off; source distance, delay, gain, polarity, and frequency-dependent directivity.
- First-order image-source paths from side walls, front wall and floor; absorption and crowd-dependent high-frequency filtering; an independent deterministic stereo convolution tail.
- HRTF rendering of direct/reflected main paths; coherent sub paths sum before a common frontal HRTF stage. Optional stereo sub routing.
- 180 ms fixed-graph crossfades for acoustic changes, smoothed monitoring controls, stereo sample-peak limiter, actual peak/RMS/correlation meters and input/output spectra.
- Complex-pressure transfer magnitude and wrapped phase, position comparison, frequency cursor, worker-computed coverage and broadband map. All graphs use signal data or the acoustic model.
- Eight positions in a procedural Three.js terrace, matching visible/acoustic speakers, instanced cartoon crowd, moving input-reactive lasers, crowd/absorption controls, reduced graphics, fullscreen, hideable analysis and controls.
- Input-side RMS/peak, FFT band energies, positive spectral flux, transient detection and smoothed envelopes. No unreliable BPM display.

## Actual signal path

```text
Local file / selected audio input
  → smoothed input gain
  ├→ input FFT and unmodified stereo metering
  ├→ separate stereo dry gain ─────────────────────────────────┐
  └→ L/R splitter, optional coherent mono sub sum              │
      → per-source LR4 low/high pass at 90 Hz (60–140 Hz)       │
      → 28 Hz sub high-pass                                   │
      → source-specific propagation delays and 1/r gains       │
      → per-path low-pass directivity / boundary filtering     │
      → main path HRTFs / coherent sub bus then common HRTF    │
      + independent high-passed late convolution tail          │
      → optional nonlinear drive, disabled by default          │
      → 180 ms graph crossfade → club blend gain ───────────────┤
                                                              ↓
                 monitoring gain → stereo-linked sample limiter
                   → output FFT / stereo meters → headphones
```

Speaker processing delay and propagation are fixed within each graph; changes crossfade two states instead of moving delay taps. Panner rolloff is zero: distance loss is applied once in the propagation stage. Butterworth Q is converted to Web Audio's dB-based Q before constructing the LR4 cascade. The actual crossover is validated with offline impulse renders at both 44.1 and 48 kHz.

## DAW input on macOS

1. Install **BlackHole 2ch** from [the official BlackHole website](https://existential.audio/blackhole/). The app does not install drivers or change OS audio settings.
2. In **Ableton Live**, select BlackHole 2ch in Settings → Audio → Audio Output Device. In **FL Studio**, select it in Options → Audio Settings → Device (wording varies by version).
3. Keep browser/macOS output on your **physical headphones**, not BlackHole. Check both devices' sample rates in Audio MIDI Setup.
4. Open **DAW / live input**, choose BlackHole 2ch, then Start monitoring and allow device capture. Refresh after permission if device labels were hidden.
5. Disable duplicate dry monitoring. Never send this browser's output into its own virtual input. The browser cannot automatically prevent an OS-level loop.
6. Send a quiet test signal from the DAW. Check input meters, channel count, actual processing settings and output meters before increasing monitoring level. Stop monitoring releases all input tracks.

No ordinary browser API accesses Ableton or FL Studio's master bus directly. This app captures the selected device. Capture latency, DAW buffers, device configuration and browser output routing affect the result. Browser-reported output latency is shown when available; it is not a measured round-trip value.

## Validation results

See [docs/testing.md](docs/testing.md) for evidence and exact limitations. DSP/acoustics and worklet tests passed (15). Strict type checking and production build passed. Five real browser audio checks passed, including actual venue rendering: a 60 Hz sine produced a **9.20 dB front/rear difference** under default assumptions. The overload test bounds sample peaks to approximately 0.88.

The six Playwright scenarios are provided, but the attempted runner was **blocked before test execution** because macOS Chrome launch aborted under the execution sandbox. They are not reported as passes. UI rendering and selected interactions were inspected using the provided browser. Physical BlackHole/DAW capture, subjective listening quality, Safari-specific behavior, long sessions and Apple Silicon performance targets require manual verification.

## Acoustic limits and interpretation

This is an analytical MVP, not a calibrated room solver. Dimensions, PA response and materials are assumed. No real venue/speaker measurements are included. Relative levels are **not calibrated SPL**. Headphone response is not compensated. Do not attempt to recreate nightclub listening levels in headphones.

The terrace has no modeled ceiling and an open rear boundary, so sealed-room modal equations would be inappropriate. Low-frequency variation follows coherent source/reflection delay summation, not randomly assigned EQ dips. First-order boundaries are an efficient approximation; diffraction, scattering, wave impedance, higher-order modes and true crowd occlusion are absent. Every reflection image is treated as an infinite-plane approximation without visibility clipping near wall edges.

Transfer/phase charts show the coherent **mono probe**, pre-HRTF PA plus first-order boundary model. They exclude diffuse late reverb, the limiter, monitor gain, headphone response and nonlinear-drive harmonics. Broadband coverage treats L/R as uncorrelated and mono subs as coherent; it is a sparse nine-band energy average, not a measured diffuse-field result. Stereo-sub mode's coverage chart remains a coherent mono probe, as labeled. Crossfading graphs temporarily differs from either steady-state response.

The optional level compensation uses a bounded broadband model estimate (±12 dB maximum). It is not LUFS or measured loudness matching. Main and sub gains are conservative generic assumptions, not a manufacturer's calibrated PA alignment. Minimum distance is 1 m; nearby physical singularities are deliberately avoided.

## Troubleshooting / performance

- No sound: click Play to satisfy autoplay, check mute and output gain, then verify system output. If returning from live input, select a file and press Play.
- Missing input: use localhost/HTTPS; allow browser device access and macOS Privacy & Security microphone permission. Refresh device list. A browser may provide mono or leave music-processing settings unreported; warnings show actual settings.
- Unsupported codec: convert locally to WAV or MP3. File decoding does not send your file anywhere.
- Weak/uneven bass: compare other positions and A/B. Distance and coherent cancellation are intentional; monitor gain is separate from sub trim.
- Low frame rate: select Low graphics or hide controls/analysis. Instanced crowds reduce draw calls. Audio runs in native nodes and a worklet; coverage runs in a worker. Graph construction and short tail generation are control-thread work, not worklet calculations. No measured 60 FPS or dropout guarantee is claimed.
- Resources: files above 100 MiB skip waveform decoding. Procedural tail and per-position graph creation allocate on parameter changes, never in the sample loop. Debounced edits avoid rebuilding every frame. Rapid repeated edits can briefly increase graph count during crossfades.
- Offline fonts: typography falls back to local sans-serif if Google Fonts is unavailable. Audio processing never uses the network; optional font requests do not include audio data.

## Architecture and next steps

Read [audio architecture](docs/audio-architecture.md), [model assumptions](docs/acoustic-assumptions.md), [venue format](docs/venue-format.md), [testing](docs/testing.md), and [native migration](docs/native-migration.md).

Highest-priority improvements:

1. Headphone listening comparisons and hardware DAW/BlackHole validation; measure round-trip latency and long-session dropout behavior on the target Mac.
2. Add measured PA transfer/directivity and binaural room responses, then calibrate relative band gains and validate predicted coverage against measurements.
3. Upgrade boundary visibility and frequency-dependent scattering, diffuse tail calibration, and transition normalization; expand impulse/sweep test tolerances.
4. Add custom SOFA HRTFs, native audio device selection where supported, head tracking and a portable C++ DSP core.
5. Expand per-speaker UI editing, additional venues, visual lighting presets and longer-track waveform workers. Current engineering settings expose crossover, stereo subs, trim and drive; full speaker definitions are data-level configuration.
