import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, it, expect } from "vitest";
const code = readFileSync(
  new URL("../public/meter-worklet.js", import.meta.url),
  "utf8",
);
function processor(fs = 48000, limit = true) {
  const reports: unknown[] = [];
  const sandbox = {
    sampleRate: fs,
    AudioWorkletProcessor: class {
      port = { postMessage: (value: unknown) => reports.push(value) };
    },
    registerProcessor: (_name: string, ctor: unknown) => {
      sandbox.Processor = ctor;
    },
    Processor: undefined as unknown,
  };
  runInNewContext(code, sandbox);
  const Constructor = sandbox.Processor as new (options: {
    processorOptions: { limit: boolean };
  }) => {
    process: (inputs: Float32Array[][], outputs: Float32Array[][]) => boolean;
  };
  return { node: new Constructor({ processorOptions: { limit } }), reports };
}
describe("actual worklet algorithm", () => {
  it("bounds stereo overload while preserving common gain", () => {
    const { node } = processor();
    const left = new Float32Array(128).fill(4),
      right = new Float32Array(128).fill(-2),
      l = new Float32Array(128),
      r = new Float32Array(128);
    node.process([[left, right]], [[l, r]]);
    for (let i = 0; i < 128; i++) {
      expect(Math.abs(l[i])).toBeLessThanOrEqual(0.880001);
      expect(l[i]).toBeCloseTo(-r[i] * 2, 6);
    }
  });
  it("input metering path does not limit", () => {
    const { node } = processor(48000, false),
      out = new Float32Array(128);
    node.process(
      [[new Float32Array(128).fill(2)]],
      [[out, new Float32Array(128)]],
    );
    expect(out[0]).toBe(2);
  });
  it("sanitizes nonfinite output samples and meter values", () => {
    const { node, reports } = processor();
    const signal = new Float32Array(128).fill(1);
    signal[1] = Infinity;
    signal[2] = NaN;
    for (let i = 0; i < 40; i++) {
      const out = new Float32Array(128);
      node.process([[signal]], [[out, new Float32Array(128)]]);
      expect(out.every(Number.isFinite)).toBe(true);
    }
    expect(JSON.stringify(reports)).not.toContain("null");
  });
});
