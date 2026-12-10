# Afterhours agent guide

Afterhours is a local React/TypeScript nightclub listening simulator. Read the relevant guide before changing a subsystem. Current code is authoritative; older V1/V2/V3 reports are historical evidence, not necessarily the current implementation.

```text
AGENTS.md                         # Entry point and shared development rules
README.md                         # Brief product overview and local startup
 docs/agents/
 ├── general.md                   # Architecture, commands, UI, state and validation
 ├── audio.md                     # Signal chain, acoustic config, assets and latency
 └── lighting.md                  # Production config, music analysis and rendering
```

- All tasks: read [general context](docs/agents/general.md).
- Audio, venue geometry, listening positions or acoustic controls: also read [audio configuration](docs/agents/audio.md).
- Lasers, crowd, screens, music analysis or production presets: also read [lighting configuration](docs/agents/lighting.md).
- Cross-subsystem work: read both. Geometry and shared input analysis affect sound and visuals.

## Shared rules

- Preserve the V3 audio engine during visual changes and preserve the immersive venue during audio changes.
- Keep the viewport free of engineering dashboards and unnecessary overlays. Diagnostics belong outside the scene.
- Keep headphone profile controls out of the product unless the user requests them.
- Use the existing stack and incremental changes. Do not migrate frameworks or add heavy rendering/audio dependencies without a concrete need.
- Maintain continuous playback, stable scene identities and responsive settings. Do not restart sources or remount the scene to apply a preset.
- Run relevant tests and the production build for code changes. Report actual results and distinguish automated checks from listening, device and performance measurements.
- Do not claim measured nightclub accuracy, commercial-product equivalence, stable 60 FPS or hardware latency without supporting measurements.
- Update these guides when architecture/configuration changes. Keep the README brief; put deeper explanations in docs.
