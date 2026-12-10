// Individual physical sources, without diffuse tail: useful for REW / coherent sum inspection.
import { createServer } from "vite";
import fs from "node:fs";
const server = await createServer({ server: { middlewareMode: true } });
try {
  const { generateBrir } = await server.ssrLoadModule(
    "/src/audio/brir/generator.ts",
  );
  const { parseHrtf } = await server.ssrLoadModule("/src/audio/brir/hrtf.ts");
  const { encodeBrir } = await server.ssrLoadModule(
    "/src/audio/brir/format.ts",
  );
  const { defaults, venue } = await server.ssrLoadModule(
    "/src/venues/terrace.ts",
  );
  const raw = fs.readFileSync("public/acoustics/hrtf-48000.bin");
  const hrtf = parseHrtf(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  );
  fs.mkdirSync("docs/v3-diagnostics/sources", { recursive: true });
  const results = [];
  for (const speaker of venue.speakers) {
    const start = performance.now();
    const brir = generateBrir(
      hrtf,
      defaults,
      venue.positions.find((p) => p.id === "center").point,
      "direct",
      false,
      [speaker],
    );
    const file = `${speaker.id}-48000.bin`;
    fs.writeFileSync(
      `docs/v3-diagnostics/sources/${file}`,
      Buffer.from(encodeBrir(brir)),
    );
    results.push({
      speaker,
      file,
      metadata: brir.metadata,
      wallMs: performance.now() - start,
    });
  }
  fs.writeFileSync(
    "docs/v3-diagnostics/sources/manifest.json",
    JSON.stringify(
      {
        sampleRate: 48000,
        component: "direct",
        order: ["LL", "LR", "RL", "RR"],
        sources: results,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify(
      {
        sources: results.length,
        wallMs: results.map((x) => Math.round(x.wallMs)),
        memoryBytes: process.memoryUsage(),
      },
      null,
      2,
    ),
  );
} finally {
  await server.close();
}
