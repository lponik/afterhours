import { createServer } from "vite";
import fs from "node:fs";
const server = await createServer({ server: { middlewareMode: true } });
const { generateBrir, pinkPower } = await server.ssrLoadModule(
    "/src/audio/brir/generator.ts",
  ),
  { parseHrtf } = await server.ssrLoadModule("/src/audio/brir/hrtf.ts"),
  { encodeBrir } = await server.ssrLoadModule("/src/audio/brir/format.ts"),
  { defaults, venue } = await server.ssrLoadModule("/src/venues/terrace.ts"),
  { acousticV3 } = await server.ssrLoadModule("/src/venues/acoustic-v3.ts");
const sampleRates = process.argv.slice(2).map(Number);
if (!sampleRates.length) sampleRates.push(44100, 48000, 96000);
if (sampleRates.some((rate) => ![44100, 48000, 96000].includes(rate)))
  throw Error("Supported rates: 44100 48000 96000");
const previous = fs.existsSync("public/acoustics/manifest.json")
  ? JSON.parse(fs.readFileSync("public/acoustics/manifest.json", "utf8"))
  : null;
const manifest = {
  version: 3,
  order: ["LL", "LR", "RL", "RR"],
  normalization: false,
  calibration: Object.fromEntries(
    Object.entries(previous?.calibration || {}).filter(
      ([rate]) => !sampleRates.includes(Number(rate)),
    ),
  ),
  assets: (previous?.assets || []).filter(
    (asset) => !sampleRates.includes(asset.sampleRate),
  ),
  config: acousticV3,
};
fs.mkdirSync("public/acoustics", { recursive: true });
for (const sampleRate of sampleRates) {
  const raw = fs.readFileSync(`public/acoustics/hrtf-${sampleRate}.bin`),
    data = parseHrtf(
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    );
  let reference;
  for (const p of venue.positions) {
    const brir = generateBrir(
        data,
        defaults,
        p.point,
        "full",
        p.id === "center",
      ),
      filename = `palma-${p.id}-${sampleRate}.bin`;
    fs.writeFileSync(
      `public/acoustics/${filename}`,
      Buffer.from(encodeBrir(brir)),
    );
    manifest.assets.push({
      positionId: p.id,
      pinkPower: pinkPower(brir.channels, sampleRate),
      sampleRate,
      file: filename,
      bytes: fs.statSync(`public/acoustics/${filename}`).size,
      ...brir.metadata,
    });
    if (p.id === "center") {
      reference = brir;
      for (const [component, channels] of Object.entries(brir.components)) {
        fs.writeFileSync(
          `public/acoustics/center-${component}-${sampleRate}.bin`,
          Buffer.from(encodeBrir({ ...brir, channels })),
        );
      }
    }
    console.log(
      sampleRate,
      p.id,
      Math.round(brir.metadata.generationMs) + " ms",
      brir.metadata.paths + " paths",
    );
  }
  const power = pinkPower(reference.channels, sampleRate),
    gain = 1 / Math.sqrt(power);
  manifest.calibration[sampleRate] = {
    referencePosition: "center",
    signal:
      "independent stereo pink spectrum, 30–16000 Hz, unity dry reference",
    uncalibratedPinkPower: power,
    gain,
    gainDb: 20 * Math.log10(gain),
    headroomDb: -6,
  };
}
fs.writeFileSync(
  "public/acoustics/manifest.json",
  JSON.stringify(manifest, null, 2) + "\n",
);
fs.writeFileSync(
  "docs/venue-acoustics-v3.json",
  JSON.stringify(acousticV3, null, 2) + "\n",
);
await server.close();
