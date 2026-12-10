# V3 engineering references and licensing decisions

Reviewed public documentation, December 2026. Commercial descriptions establish useful architectural concepts, not access to proprietary algorithms or evidence that Afterhours matches their sound. No commercial response assets or reverse-engineered code are included.

| Reference | Publicly documented lesson / V3 decision |
|---|---|
| [dSONIQ Realphones](https://www.dsoniq.com/realphones_userguide) | Separate speaker/room rendering and headphone correction; retain a clear reference target. |
| [Slate VSX Club Indey](https://stevenslateaudio.com/vsx/expansions/club-indey) | Club listening context is a useful monitoring comparison; marketing claims do not supply reproducible transfer functions. No equivalence claim. |
| [Audified MixChecker Ultra manual](https://audified.com/wp-content/uploads/2024/06/MixChecker-Ultra-User-Manual.pdf) | Translation checks across reproduction conditions; preserve source playback and distinguish monitoring from mastering. |
| [Waves Nx manual](https://assets.wavescdn.com/pdf/plugins/nx-v3.pdf) | Binaural room/head orientation and headphone correction are separate concerns. V3 supports manual yaw, not sensor head tracking. |
| [SoundID Virtual Monitoring](https://www.sonarworks.com/soundid-vm-pro/virtual-monitoring) | Headphone calibration matters to virtual room translation. No measured correction is invented for an unknown headphone. |
| [APL Virtuoso manual](https://apl-hud.com/wp-content/uploads/2024/10/APL-Virtuoso-Manual.pdf) | Spatial response/SOFA workflow informs modular ear-response import and metadata. No APL responses redistributed. |
| [Unveil simulator](https://unveilmusic.app/club-sound-simulator) | Publicly describes EQ and decaying-noise responses. V3 instead calculates independent coherent source paths and a measured-HRTF four-path matrix; no claim of product comparison. |
| [L-Acoustics Soundvision](https://www.l-acoustics.com/products/soundvision/) | Geometry, loudspeaker configuration and coverage should agree. V3 imports existing visible source coordinates. |
| [EASE Focus 3 guide](https://www.afmg.eu/sites/default/files/2021-09/EASE%20Focus%203%20User%27s%20Guide.pdf) | Coherent complex pressure and incoherent power sums are different predictions. V3 coherent sub tests sum pressure before magnitude. No proprietary loudspeaker balloons used. |
| [ODEON](https://odeon.dk/faq/has-odeon-been-optimized-for-fast-calculations/) | Image-source and ray methods can be hybridized. V3 uses finite images plus a statistical tail; it is not an ODEON-grade ray solver. |
| [Steam Audio guide](https://valvesoftware.github.io/steam-audio/doc/capi/guide.html) | Separate direct, reflected and binaural response preparation. [Apache-2.0 SDK](https://github.com/ValveSoftware/steam-audio/blob/master/LICENSE.md) evaluated; not bundled because native SDK/WASM complexity is unnecessary for fixed positions. |
| [Pyroomacoustics](https://pyroomacoustics.readthedocs.io/) | Image sources/hybrid ray tracing are viable offline alternatives. MIT library evaluated; not installed. Custom shared TS generator avoids browser/offline model drift. |
| [Impulcifer](https://github.com/jaakkopasanen/Impulcifer) | Personalized BRIR measurement is a meaningful future accuracy upgrade. No code/assets incorporated. |
| [REW group delay](https://www.roomeqwizard.com/help/help/html/graph_groupdelay.html) | Delay is phase slope; interpretation needs propagation/time reference and deep-null masking. Actual four-path WAVs are exported for external inspection. |
| [L-Acoustics KS28](https://www.l-acoustics.com/products/KS28/) | Published low-frequency bandwidth/configuration informs a generic PA class only. No claim of measured KS28/Funktion-One replication. |
| [Web Audio ConvolverNode](https://www.w3.org/TR/webaudio-1.0/#ConvolverNode) | Four-channel matrix semantics, normalization and response replacement informed native routing tests and parallel-node transitions. |

## Dataset and dependency decisions

- **Bundled MIT KEMAR:** [official source and terms](https://sound.media.mit.edu/resources/KEMAR.html), [SOFA distribution](https://sofacoustics.org/data/database/mit/), exact SHA-256 and full citation/license in the assets. Unrestricted use with citation requested. Shared diffuse-field preparation follows the [MIT FAQ](https://sound.media.mit.edu/resources/KEMAR/KEMAR-FAQ.txt). The original MIT diffuse.zip was inspected as a reference, not bundled. Raw and derived data remain labeled measured HRTF plus simulated venue.
- **SOFA:** [format/project](https://sofacoustics.org/) provides coordinate/receiver/delay conventions. V3 explicitly preserves ITD and ear order. Compatible HRIR preprocessing is supported; arbitrary SOFA conventions/delays require an adapter.
- **SONICOM:** [official dataset description](https://www.axdesign.co.uk/tools-and-devices/sonicom-hrtf-dataset) offers appropriate multi-subject/compensated/rate variants. Research-purpose wording and broader license descriptions require resolving exact chosen-release rights before redistribution. Not bundled; no assumption that all photos/measurements share software licensing.
- **APL 360-degree BRIR:** evaluated as an external measured alternative; exact redistribution terms were not verified in accessible documentation. Not bundled or represented as terrace measurements.
- **Surrey/S3A:** [dataset record](https://openresearch.surrey.ac.uk/esploro/outputs/dataset/99512517702346) and [access terms](https://kahlan.eps.surrey.ac.uk/data/s3a/public/s3arir_register2.php) describe academic restrictions for the reviewed distribution. An unrelated room would also not represent Palma. Not bundled.
- **AutoEq:** [code license](https://github.com/jaakkopasanen/AutoEq/blob/master/LICENSE) is MIT, but third-party measurements/profile provenance need separate verification. No downloaded measurements or profile database included. A local compatible-text parser is original code.
- **Offline tooling:** NumPy (BSD), SciPy (BSD), h5py (BSD), Matplotlib (PSF-based license). Python runs only for preparation/diagnostics; the runtime app does not need Python or these dependencies. Exact installed versions are recorded in `scripts/requirements-acoustics.txt`; environment itself is not shipped.

Source manifests distinguish assumed PA/material properties from measured ear responses. Unresolved data rights lead to exclusion, not invented licensing claims.
