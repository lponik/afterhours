import { AudioEngine } from "../engine";
import { HeadphoneCorrection, validateProfile } from "../headphones";
import { decodeBrir, nativeBuffer, encodeBrir } from "./format";
import { defaults, venue, type Settings } from "../../venues/terrace";
import type { Brir } from "./generator";
const results = document.querySelector("#results")!,
  summary = document.querySelector("#summary")!;
const assert = (value: boolean, message: string) => {
  if (!value) throw Error(message);
};
const b64 = (buffer: ArrayBuffer) => {
  let str = "";
  for (const x of new Uint8Array(buffer)) str += String.fromCharCode(x);
  return btoa(str);
};
const exportData: Record<string, unknown> = {
  created: new Date().toISOString(),
  engine: "native Web Audio offline",
  notes: "Offline timing is not real-time CPU or device round-trip latency",
};
async function load(name: string) {
  const r = await fetch("/acoustics/" + name);
  if (!r.ok) throw Error("Missing asset " + name);
  return decodeBrir(await r.arrayBuffer());
}
function source(
  context: OfflineAudioContext,
  left: Float32Array,
  right: Float32Array,
) {
  const b = context.createBuffer(2, left.length, context.sampleRate);
  b.copyToChannel(Float32Array.from(left), 0);
  b.copyToChannel(Float32Array.from(right), 1);
  const node = context.createBufferSource();
  node.buffer = b;
  return node;
}
const peak = (x: Float32Array) =>
  x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
async function captureV2(fs: number) {
  const length = Math.ceil(fs * 1.05),
    offset = Math.ceil(fs * 1.2),
    c = new OfflineAudioContext(2, offset + length, fs),
    e = new AudioEngine();
  e.context = c as unknown as AudioContext;
  e.input = c.createGain();
  e.wet = c.createGain();
  e.wet.connect(c.destination);
  const graph = e.build(
    { ...defaults, engineVersion: "v2", clubTrim: 1.5 },
    venue.positions[3].point,
  );
  graph.gain.gain.value = 10 ** (1.5 / 20);
  const left = new Float32Array(offset + length),
    right = new Float32Array(offset + length);
  left[0] = 1;
  right[offset] = 1;

  const input = c.createBufferSource();
  const buffer = c.createBuffer(2, left.length, fs);
  buffer.copyToChannel(left, 0);
  buffer.copyToChannel(right, 1);
  input.buffer = buffer;
  input.connect(e.input);
  input.start();
  const out = await c.startRendering();
  return [
    out.getChannelData(0).slice(0, length),
    out.getChannelData(1).slice(0, length),
    out.getChannelData(0).slice(offset, offset + length),
    out.getChannelData(1).slice(offset, offset + length),
  ];
}
document.querySelector("#run")!.addEventListener("click", async () => {
  results.innerHTML = "";
  summary.textContent = "Running…";
  let passed = 0,
    failed = 0;
  const test = async (name: string, fn: () => Promise<string>) => {
    const li = document.createElement("li");
    results.append(li);
    li.textContent = "RUN " + name;
    try {
      li.textContent = "PASS " + name + " — " + (await fn());
      passed++;
    } catch (e) {
      li.className = "fail";
      li.textContent =
        "FAIL " + name + " — " + (e instanceof Error ? e.message : String(e));
      failed++;
    }
  };
  for (const fs of [44100, 48000, 96000])
    await test(`Native four-path channel order and latency at ${fs} Hz`, async () => {
      const c = new OfflineAudioContext(2, 512, fs),
        ir = c.createBuffer(4, 64, fs);
      const gains = [0.3, 0.2, -0.1, 0.4],
        indices = [5, 7, 11, 13];
      for (let i = 0; i < 4; i++) ir.getChannelData(i)[indices[i]] = gains[i];
      const node = c.createConvolver();
      node.normalize = false;
      node.channelCount = 2;
      node.channelCountMode = "explicit";
      node.buffer = ir;
      const left = new Float32Array(512),
        right = new Float32Array(512);
      left[2] = 1;
      right[100] = 1;
      const input = source(c, left, right);
      input.connect(node).connect(c.destination);
      input.start();
      const before = performance.now(),
        out = await c.startRendering();
      let error = 0;
      for (let i = 0; i < 512; i++) {
        const a = (i === 7 ? 0.3 : 0) + (i === 111 ? -0.1 : 0),
          b = (i === 9 ? 0.2 : 0) + (i === 113 ? 0.4 : 0);
        error = Math.max(
          error,
          Math.abs(a - out.getChannelData(0)[i]),
          Math.abs(b - out.getChannelData(1)[i]),
        );
      }
      assert(error < 1e-6, `matrix channel mapping error ${error}`);
      exportData[`routing${fs}`] = {
        error,
        extraOfflineSamples: 0,
        renderWallMs: performance.now() - before,
      };
      return `order [LL, LR, RL, RR], max error ${error.toExponential(2)}, no extra offline sample offset`;
    });
  const fs = 48000;
  let nativeV3: Float32Array[] = [];
  await test("Full generated BRIR through native convolution vs independent time-domain matrix", async () => {
    const response = await load(`palma-center-${fs}.bin`),
      length = response.channels[0].length,
      c = new OfflineAudioContext(2, length + 64, fs),
      node = c.createConvolver();
    node.normalize = false;
    node.channelCount = 2;
    node.channelCountMode = "explicit";
    node.buffer = nativeBuffer(c, response);
    const left = new Float32Array(length + 64),
      right = new Float32Array(length + 64);
    for (let i = 0; i < 32; i++) {
      left[i] = Math.sin(i * 1.23) * 0.1;
      right[i] = Math.cos(i * 0.82) * 0.07;
    }
    const input = source(c, left, right);
    input.connect(node).connect(c.destination);
    input.start();
    const started = performance.now(),
      out = await c.startRendering();
    let error = 0;
    for (let ear = 0; ear < 2; ear++) {
      const expected = new Float64Array(length + 64);
      for (let j = 0; j < 32; j++)
        for (let k = 0; k < length; k++)
          expected[j + k] +=
            left[j] * response.channels[ear][k] +
            right[j] * response.channels[2 + ear][k];
      for (let i = 0; i < expected.length; i++)
        error = Math.max(
          error,
          Math.abs(expected[i] - out.getChannelData(ear)[i]),
        );
    }
    assert(error < 3e-6, `numerical convolution error ${error}`);
    exportData.matrix = {
      maxError: error,
      renderWallMs: performance.now() - started,
    };
    return `maximum error ${error.toExponential(3)}; all four long-response paths active`;
  });
  await test("Captured V3 impulses preserve both cross-channel ear responses", async () => {
    const response = await load(`palma-center-${fs}.bin`),
      len = response.channels[0].length,
      offset = 57600,
      c = new OfflineAudioContext(2, offset + len, fs),
      node = c.createConvolver();
    node.normalize = false;
    node.buffer = nativeBuffer(c, response);
    const left = new Float32Array(offset + len),
      right = new Float32Array(offset + len);
    left[0] = 1;
    right[offset] = 1;
    const input = source(c, left, right);
    input.connect(node).connect(c.destination);
    input.start();
    const out = await c.startRendering();
    nativeV3 = [
      out.getChannelData(0).slice(0, len),
      out.getChannelData(1).slice(0, len),
      out.getChannelData(0).slice(offset),
      out.getChannelData(1).slice(offset),
    ];
    let error = 0;
    for (let ch = 0; ch < 4; ch++) {
      assert(peak(nativeV3[ch]) > 0.001, "silent matrix path");
      for (let i = 0; i < len; i++)
        error = Math.max(
          error,
          Math.abs(nativeV3[ch][i] - response.channels[ch][i]),
        );
    }
    assert(error < 3e-6, `impulse mismatch ${error}`);
    exportData.v3 = b64(encodeBrir({ sampleRate: fs, channels: nativeV3 }));
    return `four independently captured transmission paths; max error ${error.toExponential(3)}`;
  });
  await test("Native headphone PEQ and smooth correction bypass remain finite", async () => {
    const c = new OfflineAudioContext(2, 48000, fs),
      input = c.createGain(),
      output = c.createGain();
    output.connect(c.destination);
    const correction = new HeadphoneCorrection(c, input, output);
    const profile = validateProfile(
      {
        name: "Synthetic validation filter (not a headphone measurement)",
        preamp: -4,
        filters: [{ type: "peaking", frequency: 1000, gain: 3, q: 1 }],
        source: "test",
        target: "test",
      },
      fs,
    );
    correction.apply(true, profile);
    const osc = c.createOscillator(),
      gain = c.createGain();
    gain.gain.value = 0.1;
    osc.frequency.value = 1000;
    osc.connect(gain).connect(input);
    osc.start();
    const out = await c.startRendering();
    assert(out.getChannelData(0).every(Number.isFinite), "invalid EQ samples");
    assert(peak(out.getChannelData(0)) < 0.11, "unexpected EQ gain");
    correction.dispose();
    return `peak ${peak(out.getChannelData(0)).toFixed(5)}; common stereo EQ; conservative preamp`;
  });
  await test("Parallel convolver position transitions with sustained bass are finite and peak-bounded", async () => {
    const a = await load(`palma-front-${fs}.bin`),
      b = await load(`palma-rear-${fs}.bin`),
      c = new OfflineAudioContext(2, fs * 2, fs),
      first = c.createConvolver(),
      second = c.createConvolver(),
      ga = c.createGain(),
      gb = c.createGain();
    first.normalize = second.normalize = false;
    first.buffer = nativeBuffer(c, a);
    second.buffer = nativeBuffer(c, b);
    ga.gain.setValueAtTime(1, 0);
    ga.gain.setValueAtTime(1, 0.8);
    ga.gain.linearRampToValueAtTime(0, 1.04);
    gb.gain.setValueAtTime(0, 0);
    gb.gain.setValueAtTime(0, 0.8);
    gb.gain.linearRampToValueAtTime(1, 1.04);
    const osc = c.createOscillator(),
      level = c.createGain();
    osc.frequency.value = 60;
    level.gain.value = 0.2;
    osc.connect(level);
    level.connect(first).connect(ga).connect(c.destination);
    level.connect(second).connect(gb).connect(c.destination);
    osc.start();
    const out = await c.startRendering(),
      data = out.getChannelData(0);
    let jump = 0;
    for (let i = 1; i < data.length; i++) {
      assert(Number.isFinite(data[i]), "invalid transition sample");
      jump = Math.max(jump, Math.abs(data[i] - data[i - 1]));
    }
    assert(
      peak(data) < 0.25 && jump < 0.015,
      "transition spike or discontinuity",
    );
    exportData.transition = { samplePeak: peak(data), maxSampleStep: jump };
    return `peak ${peak(data).toFixed(5)}, maximum sample step ${jump.toFixed(6)}; no source restart`;
  });
  await test("Capture legacy V2 source graph for gain-matched SciPy comparison", async () => {
    const before = performance.now(),
      channels = await captureV2(fs);
    assert(
      channels.every((c) => peak(c) > 0.001),
      "silent legacy source",
    );
    exportData.v2 = b64(encodeBrir({ sampleRate: fs, channels }));
    exportData.sampleRate = fs;
    exportData.legacyRenderWallMs = performance.now() - before;
    return `legacy 4-path response exported at ${fs} Hz; comparison calibration is computed offline`;
  });
  const text = JSON.stringify(exportData);
  document.querySelector("#export")!.textContent = text;
  summary.textContent = `${passed} passed · ${failed} failed · ${(text.length / 1048576).toFixed(2)} MiB export`;
});
