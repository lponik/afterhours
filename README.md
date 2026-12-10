# Afterhours

A local nightclub listening simulator with an immersive venue, reactive production and a stylized crowd.

## Audio

V3 uses four-path stereo-to-binaural convolution to simulate sound from the PA reaching both ears. Responses combine measured KEMAR HRTFs with simulated speaker propagation, coherent subs, early reflections and a restrained reverberant tail. Listening positions have distinct responses; acoustic changes prepare in a background worker. Palma Terrace is a fictional venue, not a measured nightclub reproduction.

## Lighting

A shared music-analysis service drives lasers, screens and crowd movement from the original audio. Five presets—Underground, Liquid Sky, Geometry, Terrace and Peak Time—coordinate beat pulses, longer cue variations, breakdowns and drops. Instanced rendering and continuous animation clocks keep scene objects persistent.

## Run locally

Use Node.js 22+ and npm:

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. Choose a local track and press Play, or use the live audio input. Headphones are recommended. Prepared acoustic assets are included; Python is only needed to regenerate them.

For development guidance, see [AGENTS.md](AGENTS.md).
