# Repeatable V3 listening and hardware checks

The exported files support testing; no subjective listening results are claimed.

1. Use a quiet room, fixed physical headphone volume and a trusted headphone target compatible with the diffuse-field HRTF reference. Disable other spatializers/EQ unless they are the one intentionally tested correction. Start quietly. Do not change the system volume between conditions.
2. Import `audition-groove-{dry,v2-legacy,v3-direct,v3-direct-early,v3-full}.wav` onto separate DAW tracks with their original start times. These files have static identical active-program RMS, common stereo gains and retained acoustic delays/tails. Solo one at a time; randomize names/order, repeat blind trials. They are RMS-matched, not perceptual LUFS-matched. Record residual loudness bias before judging timbre.
3. `groove-*`, `pink-*` and `sweep-*` use a fixed independent-stereo pink reference instead. Those preserve differences in the spectrum-dependent level of the source material. Do not use the louder condition as evidence of fidelity. Inputs and the four-channel component IRs are included for independent SciPy/REW/DAW checks; channel order is LL/LR/RL/RR, not surround speaker order.
4. Headphone profiles are omitted at the user’s request. No sixth correction-enabled comparison is supplied. Use the five-condition comparison to assess the venue engine and record which headphones were used. The binaural reference is diffuse-field; individual headphone response remains a limitation.
5. Repeat with your own licensed electronic tracks: straight kicks, UKG bass, sustained sub, short bass transients, wide stabs, pads, dense percussion, vocals, breakdowns and drops. The supplied groove is synthetic and contains no vocals. Render the same source section and level each time; keep compression/limiting off for offline reference renders. Match active-program RMS or documented BS.1770 integrated loudness before blind comparison. The browser's V2 selector is an unmatched diagnostic reference; use the offline captures for fair comparison.
6. Score kick attack/body, bass note separation, transient clarity, externalization, image stability, voice intelligibility, HF detail, room impression and fatigue (1–7), plus free notes. Compare center, front, wall, rear and booth at the **same fixed club gain**; do not erase real coverage differences with per-position normalization. Compare commercial products only if you actually have access, using their documented calibration. Record product/settings rather than inferring equivalence.

## Live stability and latency protocol

- For each 44.1/48/96 kHz device rate: run a 30-minute stereo loop, then clean loopback monitoring. Log browser/OS/device/buffer settings, `AudioContext.baseLatency/outputLatency` if available, CPU sample windows, cache size and audible dropout timestamps. Distinguish renderer CPU from total Three.js/GPU workload. Repeat with reduced graphics.
- Seek, pause/resume, switch all cached positions repeatedly, change yaw/crowd/sub/crossover, rapidly supersede pending preparations, switch legacy/V3, reset. Watch peak protection and ensure the track time keeps advancing. Current response should remain audible during worker preparation.
- Use an external physical loopback to measure input-to-output impulse delay; subtract known hardware loop delay only when independently measured. Offline convolution offset is not round-trip latency. Record direct acoustic propagation separately from driver/OS/DAW buffering.
- Check the DAW loopback is stereo, uncompressed and free of echo cancellation, AGC, noise suppression and system playback feedback. Actual device capabilities can differ from requested capture constraints. Test permission denial and device removal without losing local-file playback.
- Compare bursts, impulses, 60 Hz, pink/white noise and sweeps. Inspect sample and oversampled peaks, NaN/Inf, unexpected channel inversion, unbounded gain and discontinuities. Numerical peak bounds do not prove a transition inaudible; listen especially during sustained bass and silent-to-loud changes.

## Reproduce the supplied numerical evidence

```sh
npm install
npm test
npm run build
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements-acoustics.txt
npm run acoustics:hrtf       # downloads official SOFA into work/ if absent
npm run acoustics:generate   # all 8 positions × 3 rates; optional rate argument
npm run acoustics:sources    # individual center direct sources
npm run dev
```

Open `/v3-validation.html`, run all checks, expand Native response export and save the JSON as `work/browser-native.json`. This must be regenerated after changing response assets. Then run `npm run acoustics:analyze`. Analysis asserts native-versus-asset agreement, computes independent SciPy convolution, exports fixtures/comparisons and plots. No microphone permission is required for this diagnostic page. Source generation is deterministic apart from wall-time metadata. The app's current source root is `~/Projects/afterhours`, outside the Documents folder that previously caused macOS `uv_cwd` failures.
