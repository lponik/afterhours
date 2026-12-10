import { beforeAll, describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fft, spectrum } from "../src/audio/brir/fft";
import {
  parseHrtf,
  hrir,
  nearestHrtf,
  type HrtfData,
} from "../src/audio/brir/hrtf";
import {
  generateBrir,
  pinkPower,
  type Brir,
} from "../src/audio/brir/generator";
import { encodeBrir, decodeBrir } from "../src/audio/brir/format";
import { defaults, venue, type Speaker } from "../src/venues/terrace";
import {
  acousticPaths,
  decayTimes,
  absorptionAt,
} from "../src/venues/acoustic-v3";
import { importProfile, validateProfile } from "../src/audio/headphones";
const root = new URL("../public/acoustics/", import.meta.url),
  read = (name: string) => {
    const b = readFileSync(new URL(name, root));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  };
let hrtf: HrtfData, center: Brir;
beforeAll(() => {
  hrtf = parseHrtf(read("hrtf-48000.bin"));
  center = generateBrir(hrtf, defaults, venue.positions[3].point, "full", true);
}, 20000);
describe("measured HRTF and matrix preparation", () => {
  it("retains one measured dummy head, two ears and valid directional timing", () => {
    expect(hrtf.count).toBe(710);
    const left = nearestHrtf(hrtf, -1, 0, 0, 0),
      a = hrir(hrtf, left, 0),
      b = hrir(hrtf, left, 1);
    const peak = (x: Float32Array) => x.indexOf(Math.max(...x));
    expect(peak(a)).toBeLessThan(peak(b));
    expect(nearestHrtf(hrtf, -1, 0, 0, 180)).not.toBe(left);
    expect(hrtf.ir.every(Number.isFinite)).toBe(true);
  });
  it("FFT round trips and matches a direct discrete transform", () => {
    const re = new Float64Array([1, 0.5, -0.3, 0.2, 0, 0, 0, 0]),
      original = re.slice(),
      im = new Float64Array(8);
    fft(re, im);
    for (let k = 0; k < 8; k++) {
      let r = 0,
        i = 0;
      for (let j = 0; j < 8; j++) {
        r += original[j] * Math.cos((-2 * Math.PI * k * j) / 8);
        i += original[j] * Math.sin((-2 * Math.PI * k * j) / 8);
      }
      expect(re[k]).toBeCloseTo(r, 10);
      expect(im[k]).toBeCloseTo(i, 10);
    }
    fft(re, im, true);
    for (let i = 0; i < 8; i++) expect(re[i]).toBeCloseTo(original[i], 10);
  });
  it("encodes lossless planar LL/LR/RL/RR with no normalization", () => {
    const decoded = decodeBrir(encodeBrir(center));
    expect(decoded.sampleRate).toBe(48000);
    for (let ch = 0; ch < 4; ch++) {
      expect(decoded.channels[ch]).toEqual(center.channels[ch]);
      expect(decoded.channels[ch].some((x) => Math.abs(x) > 0.001)).toBe(true);
    }
  });
  it("full response decomposes into direct, early and late contributions", () => {
    const { direct, early, late } = center.components!;
    for (let ch = 0; ch < 4; ch++)
      for (let i = 0; i < center.channels[ch].length; i += 23)
        expect(center.channels[ch][i]).toBeCloseTo(
          direct[ch][i] + early[ch][i] + late[ch][i],
          6,
        );
    expect(center.metadata.directEnergy).toBeGreaterThan(
      center.metadata.earlyEnergy * 4,
    );
    expect(center.metadata.lateEnergy).toBeLessThan(
      center.metadata.directEnergy * 0.01,
    );
  });
  it("direct arrivals respect source distance and no late onset precedes its specified window", () => {
    const min = Math.min(
      ...center.metadata.arrivals.filter((p) => p.direct).map((p) => p.seconds),
    );
    const data = center.components!.direct;
    let before = 0,
      total = 0;
    for (const c of data)
      for (let i = 0; i < c.length; i++) {
        total += c[i] ** 2;
        if (i < (min - 0.002) * 48000) before += c[i] ** 2;
      }
    expect(before / total).toBeLessThan(0.001);
    for (const c of center.components!.late)
      expect(c.slice(0, Math.floor(0.085 * 48000)).every((x) => x === 0)).toBe(
        true,
      );
  });
  it("finite surface reflections have geometry-derived image distances", () => {
    const s = venue.speakers[0],
      p = venue.positions[3].point,
      paths = acousticPaths(s, p, defaults);
    expect(paths.length).toBeGreaterThan(2);
    expect(paths[0].delay).toBeCloseTo(
      Math.hypot(...s.position.map((v, i) => v - p[i])) / 343,
    );
    for (const x of paths) expect(x.delay).toBeGreaterThan(0);
    expect(
      paths.find((x) => x.surfaces[0] === "concrete" && !x.direct)?.distance,
    ).toBeGreaterThan(paths[0].distance);
  });
  it("open boundaries and crowd shorten frequency-dependent decay", () => {
    const open = decayTimes(defaults),
      closed = decayTimes(defaults, true),
      empty = decayTimes({ ...defaults, crowd: 0 });
    expect(open[0]).toBeGreaterThan(open[2]);
    for (let i = 0; i < 3; i++) {
      expect(open[i]).toBeLessThan(closed[i]);
      expect(open[i]).toBeLessThan(empty[i]);
    }
    expect(absorptionAt("fabric", 8000, defaults)).toBeGreaterThan(
      absorptionAt("concrete", 8000, defaults),
    );
  });
  it("coherent identical sub sources reinforce and polarity inversion cancels before magnitude", () => {
    const single: Speaker = {
      ...venue.speakers[2],
      id: "controlled",
      position: [0, 0.6, -10],
      gain: 1,
    };
    const one = generateBrir(hrtf, defaults, [0, 1.65, 1], "subs", false, [
      single,
    ]);
    const sum = generateBrir(hrtf, defaults, [0, 1.65, 1], "subs", false, [
      single,
      { ...single, id: "second" },
    ]);
    const nullResponse = generateBrir(
      hrtf,
      defaults,
      [0, 1.65, 1],
      "subs",
      false,
      [single, { ...single, id: "second", polarity: -1 }],
    );
    let max = 0;
    for (let i = 0; i < one.channels[0].length; i++) {
      expect(sum.channels[0][i]).toBeCloseTo(one.channels[0][i] * 2, 6);
      max = Math.max(max, Math.abs(nullResponse.channels[0][i]));
    }
    expect(max).toBeLessThan(1e-7);
  }, 15000);
  it("all positions/rates have finite, distinct four-path assets with common calibration", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("manifest.json", root), "utf8"),
    );
    for (const fs of [44100, 48000, 96000]) {
      const fingerprints = [];
      for (const p of venue.positions) {
        const asset = manifest.assets.find(
          (a: { positionId: string; sampleRate: number }) =>
            a.positionId === p.id && a.sampleRate === fs,
        );
        expect(asset).toBeTruthy();
        const ir = decodeBrir(read(asset.file));
        expect(ir.channels).toHaveLength(4);
        expect(ir.channels[0].length).toBe(Math.ceil(fs * 1.05));
        fingerprints.push(ir.channels[0].reduce((e, x) => e + x * x, 0));
      }
      expect(new Set(fingerprints).size).toBe(8);
    }
    expect(
      Math.abs(
        manifest.calibration["44100"].gainDb -
          manifest.calibration["96000"].gainDb,
      ),
    ).toBeLessThan(0.1);
    const g = manifest.calibration["48000"].gain;
    expect(pinkPower(center.channels, 48000) * g * g).toBeCloseTo(1, 6);
  }, 15000);
  it("orientation affects binaural matrix without changing source geometry", () => {
    const rotated = generateBrir(
      hrtf,
      { ...defaults, yaw: 90 },
      venue.positions[3].point,
      "direct",
    );
    const a = center.components!.direct[0],
      b = rotated.channels[0];
    expect(a.some((v, i) => Math.abs(v - b[i]) > 0.001)).toBe(true);
  });
});
describe("safe headphone import", () => {
  it("parses AutoEq PK and fixed-slope shelves with conservative preamp", () => {
    const p = importProfile(
      "Preamp: -4 dB\nFilter 1: ON PK Fc 100 Hz Gain 3 dB Q 1.2\nFilter 2: ON LS Fc 80 Hz Gain 2 dB Q 0.71",
      48000,
    );
    expect(p.preamp).toBe(-5);
    expect(p.filters[1].type).toBe("lowshelf");
  });
  it("rejects malformed, extreme or incompatible filters", () => {
    for (const text of [
      "garbage",
      "Preamp: 2 dB\nFilter 1: ON PK Fc 100 Hz Gain 3 dB Q 1",
      "Preamp: -3 dB\nFilter 1: ON PK Fc 100 Hz Gain 12 dB Q 1",
      "Preamp: -3 dB\nFilter 1: ON PK Fc 22000 Hz Gain 3 dB Q 1",
      "Preamp: -3 dB\nFilter 1: ON LS Fc 100 Hz Gain 3 dB Q 4",
    ])
      expect(() => importProfile(text, 44100)).toThrow();
  });
  it("does not invent a headphone profile or accept NaN coefficients", () => {
    expect(() =>
      validateProfile(
        {
          name: "test",
          preamp: -4,
          filters: [{ type: "peaking", frequency: NaN, gain: 1, q: 1 }],
        },
        48000,
      ),
    ).toThrow();
  });
});
