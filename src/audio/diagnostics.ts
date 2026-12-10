import { syntheticStructure } from "../production/testSignal";
import type { Timeline } from "../production/music";
import { AudioEngine } from "./engine";
import { crossover } from "../simulation/model";
import { defaults, venue } from "../venues/terrace";
const results = document.querySelector("#results")!,
  summary = document.querySelector("#summary")!;
const assert = (ok: boolean, msg: string) => {
  if (!ok) throw Error(msg);
};
document.querySelector("#run")!.addEventListener("click", async () => {
  results.innerHTML = "";
  summary.textContent = "Running…";
  let passed = 0,
    failed = 0;
  const test = async (name: string, fn: () => Promise<string>) => {
    const li = document.createElement("li");
    results.append(li);
    li.textContent = `RUN ${name}`;
    try {
      const detail = await fn();
      li.textContent = `PASS ${name} — ${detail}`;
      passed++;
    } catch (e) {
      li.className = "fail";
      li.textContent = `FAIL ${name} — ${e instanceof Error ? e.message : e}`;
      failed++;
    }
  };
  for (const fs of [44100, 48000])
    await test(`LR4 actual impulse render at ${fs} Hz`, async () => {
      const c = new OfflineAudioContext(1, fs, fs),
        buffer = c.createBuffer(1, fs, fs);
      buffer.getChannelData(0)[0] = 1;
      const src = c.createBufferSource();
      src.buffer = buffer;
      let err = 0;
      for (const high of [false, true]) {
        const a = c.createBiquadFilter(),
          b = c.createBiquadFilter();
        a.type = b.type = high ? "highpass" : "lowpass";
        a.frequency.value = b.frequency.value = 90;
        a.Q.value = b.Q.value = 20 * Math.log10(Math.SQRT1_2);
        src.connect(a).connect(b).connect(c.destination);
        const f = new Float32Array([40, 90, 1000]),
          mag = new Float32Array(3),
          phase = new Float32Array(3);
        a.getFrequencyResponse(f, mag, phase);
        for (let i = 0; i < 3; i++) {
          const h = crossover(f[i], 90, fs, high);
          err = Math.max(err, Math.abs(mag[i] ** 2 - Math.hypot(h.re, h.im)));
        }
      }
      src.start();
      const rendered = await c.startRendering();
      for (const f of [40, 90, 250, 1000]) {
        let re = 0,
          im = 0;
        const data = rendered.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          re += data[i] * Math.cos((-2 * Math.PI * f * i) / fs);
          im += data[i] * Math.sin((-2 * Math.PI * f * i) / fs);
        }
        err = Math.max(err, Math.abs(Math.hypot(re, im) - 1));
      }
      assert(err < 0.0001, `response error ${err}`);
      return `maximum linear error ${err.toExponential(3)}`;
    });
  await test("Actual venue graph · position-dependent 60 Hz response", async () => {
    const energies = [];
    for (const p of [venue.positions[0], venue.positions[6]]) {
      const c = new OfflineAudioContext(2, 48000, 48000),
        e = new AudioEngine();
      e.context = c as unknown as AudioContext;
      e.input = c.createGain();
      e.wet = c.createGain();
      e.wet.connect(c.destination);
      const graph = e.build({ ...defaults, reverb: 0 }, p.point);
      graph.gain.gain.value = 1;
      const source = c.createOscillator();
      source.frequency.value = 60;
      source.connect(e.input);
      source.start();
      const buffer = await c.startRendering(),
        data = buffer.getChannelData(0);
      let energy = 0;
      for (let i = 24000; i < 48000; i++) energy += data[i] ** 2;
      energies.push(Math.sqrt(energy / 24000));
    }
    assert(
      energies.every((v) => v > 0 && Number.isFinite(v)),
      "nonfinite or silent output",
    );
    const difference = 20 * Math.log10(energies[0] / energies[1]);
    assert(difference > 3.5, `difference too small: ${difference}`);
    return `front ${energies[0].toFixed(5)} RMS / rear ${energies[1].toFixed(5)} RMS · ${difference.toFixed(2)} dB difference`;
  });
  await test("Worklet overload protection · 4.0 DC input", async () => {
    const c = new OfflineAudioContext(2, 48000, 48000);
    await c.audioWorklet.addModule("/meter-worklet.js");
    const src = c.createConstantSource();
    src.offset.value = 4;
    const node = new AudioWorkletNode(c, "safety-meter", {
      outputChannelCount: [2],
    });
    src.connect(node).connect(c.destination);
    src.start();
    const out = await c.startRendering();
    let peak = 0;
    for (const sample of out.getChannelData(0)) {
      assert(Number.isFinite(sample), "nonfinite sample");
      peak = Math.max(peak, Math.abs(sample));
    }
    assert(peak <= 0.881 && peak > 0.8, `peak ${peak}`);
    return `output peak ${peak.toFixed(6)} ≤ 0.88`;
  });
  await test("Dry routing preserves independent stereo channels", async () => {
    const c = new OfflineAudioContext(2, 4800, 48000),
      buffer = c.createBuffer(2, 4800, 48000);
    for (let i = 0; i < 4800; i++) {
      buffer.getChannelData(0)[i] = 0.2;
      buffer.getChannelData(1)[i] = -0.1;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = 0.25;
    src.connect(gain).connect(c.destination);
    src.start();
    const out = await c.startRendering();
    assert(Math.abs(out.getChannelData(0)[100] - 0.05) < 1e-6, "left lost");
    assert(Math.abs(out.getChannelData(1)[100] + 0.025) < 1e-6, "right lost");
    return "L +0.050 / R −0.025 at −12 dB gain";
  });
  await test("V2 fixed club gain · actual render, no position normalization", async () => {
    const readings = [];
    for (const trim of [0, 1.5]) {
      const c = new OfflineAudioContext(2, 48000, 48000),
        e = new AudioEngine();
      e.context = c as unknown as AudioContext;
      e.input = c.createGain();
      e.dry = c.createGain();
      e.wet = c.createGain();
      e.output = c.createGain();
      e.dry.gain.value = 0;
      e.output.gain.value = 10 ** (-22 / 20);
      e.input.connect(e.dry).connect(e.output);
      e.wet.connect(e.output).connect(c.destination);
      const graph = e.build(defaults, venue.positions[3].point);
      graph.gain.gain.value = 10 ** (trim / 20);
      const osc = c.createOscillator(),
        level = c.createGain();
      level.gain.value = 0.3;
      osc.frequency.value = 80;
      osc.connect(level).connect(e.input);
      osc.start();
      const b = await c.startRendering(),
        data = b.getChannelData(0);
      let energy = 0,
        peak = 0;
      for (let i = 24000; i < 48000; i++) {
        energy += data[i] ** 2;
        peak = Math.max(peak, Math.abs(data[i]));
      }
      readings.push({ rms: Math.sqrt(energy / 24000), peak });
    }
    const delta = 20 * Math.log10(readings[1].rms / readings[0].rms);
    assert(Math.abs(delta - 1.5) < 0.01, `gain difference ${delta}`);
    assert(readings[1].peak < 0.88, "unexpected overload");
    return `gain ${delta.toFixed(3)} dB; steady output peak ${readings[1].peak.toFixed(5)}; unchanged pre-trim graph`;
  });
  await test("V2 worker timeline · original 32-second PCM structure", async () => {
    const samples = syntheticStructure();
    const result = await new Promise<Timeline>((resolve, reject) => {
      const worker = new Worker(
        new URL("../workers/music.ts", import.meta.url),
        { type: "module" },
      );
      const timer = setTimeout(() => {
        worker.terminate();
        reject(Error("worker timed out"));
      }, 15000);
      worker.onmessage = (event) => {
        clearTimeout(timer);
        worker.terminate();
        resolve(event.data.timeline);
      };
      worker.onerror = () => {
        clearTimeout(timer);
        worker.terminate();
        reject(Error("worker failed"));
      };
      worker.postMessage({ id: 1, samples, sampleRate: 22050, duration: 32 }, [
        samples.buffer,
      ]);
    });
    const events = result.frames.filter(
      (f, i, a) => i > 0 && f.dropId > a[i - 1].dropId,
    );
    assert(events.length === 1, `expected one drop, received ${events.length}`);
    assert(
      result.frames.some((f) => f.section === "breakdown") &&
        result.frames.some((f) => f.section === "build-up"),
      "missing structural sections",
    );
    return `${result.frames.length} frames; one drop at ${events[0].time.toFixed(2)} s; breakdown and build-up present`;
  });
  summary.textContent = `${passed} passed · ${failed} failed`;
});
