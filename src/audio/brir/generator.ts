import {
  acousticV3,
  acousticPaths,
  absorptionAt,
  decayTimes,
  type AcousticPath,
} from "../../venues/acoustic-v3";
import {
  venue,
  type Settings,
  type Speaker,
  type Vec,
} from "../../venues/terrace";
import { biquad, crossover, mul } from "../../simulation/model";
import { hrir, nearestHrtf, type HrtfData } from "./hrtf";
import { fft, nextPower, realImpulse, spectrum } from "./fft";
export type Component = "full" | "direct" | "early" | "late" | "mains" | "subs";
export const matrixOrder = ["LL", "LR", "RL", "RR"] as const;
export interface Brir {
  sampleRate: number;
  channels: Float32Array[];
  metadata: {
    version: number;
    position: Vec;
    yaw: number;
    component: Component;
    kind: string;
    hrtf: string;
    paths: number;
    duration: number;
    directEnergy: number;
    earlyEnergy: number;
    lateEnergy: number;
    decaySeconds: number[];
    generationMs: number;
    arrivals: {
      speaker: string;
      direct: boolean;
      seconds: number;
      hrtfIndex: number;
      surfaces: string[];
    }[];
  };
  components?: {
    direct: Float32Array[];
    early: Float32Array[];
    late: Float32Array[];
  };
}
interface ComplexArray {
  re: Float64Array;
  im: Float64Array;
}
const arrays = (n: number) =>
  Array.from({ length: 4 }, () => ({
    re: new Float64Array(n),
    im: new Float64Array(n),
  }));
const energy = (x: Float32Array[]) =>
  x.reduce((sum, c) => sum + c.reduce((a, v) => a + v * v, 0), 0);
function orientation(s: Speaker, path: AcousticPath) {
  const d = path.departure,
    dir = s.orientation,
    az = Math.atan2(d[0], d[2]) - Math.atan2(dir[0], dir[2]),
    wrap = Math.atan2(Math.sin(az), Math.cos(az));
  const el =
    Math.atan2(d[1], Math.hypot(d[0], d[2])) -
    Math.atan2(dir[1], Math.hypot(dir[0], dir[2]));
  return (
    (wrap / ((acousticV3.pa.horizontalCoverage * Math.PI) / 360)) ** 2 +
    (el / ((acousticV3.pa.verticalCoverage * Math.PI) / 360)) ** 2
  );
}
function sourceBand(
  s: Speaker,
  c: Settings,
  fs: number,
  n: number,
): ComplexArray {
  const re = new Float64Array(n / 2 + 1),
    im = new Float64Array(n / 2 + 1);
  for (let k = 0; k < re.length; k++) {
    const f = (k * fs) / n;
    let h = mul(
      crossover(f, c.crossover, fs, s.type !== "sub"),
      biquad(f, acousticV3.pa.subsonicHz, fs, true),
    );
    if (s.type !== "sub")
      h = mul(
        h,
        biquad(f, Math.min(acousticV3.pa.highRollOffHz, fs * 0.43), fs),
      );
    re[k] = h.re;
    im[k] = h.im;
  }
  return { re, im };
}
// Reuse immutable measured spectra and electrical filters across worker requests.
const preparedSpectra = new WeakMap<HrtfData, Map<number, Map<number, ComplexArray[]>>>();
const preparedBands = new Map<string, ComplexArray>();
export function generateBrir(
  data: HrtfData,
  c: Settings,
  p: Vec,
  component: Component = "full",
  withComponents = false,
  sources: Speaker[] = venue.speakers,
): Brir {
  const started = performance.now(),
    fs = data.sampleRate,
    length = Math.ceil(fs * acousticV3.tail.duration),
    n = nextPower(length + data.length + 2048),
    direct = arrays(n),
    early = arrays(n),
    cache = (() => {
      let sizes = preparedSpectra.get(data);
      if (!sizes) preparedSpectra.set(data, sizes = new Map());
      let entries = sizes.get(n);
      if (!entries) sizes.set(n, entries = new Map());
      return entries;
    })(),
    bands = new Map<string, ComplexArray>(),
    arrivals: Brir["metadata"]["arrivals"] = [];
  const referenceEq = spectrum(data.equalizer, n);
  const materialSpectra = new Map<string, Float64Array>();
  const materialResponse = (material: Parameters<typeof absorptionAt>[0]) => {
    let response = materialSpectra.get(material);
    if (!response) {
      response = new Float64Array(n / 2 + 1);
      for (let k = 0; k < response.length; k++) response[k] = Math.sqrt(1 - absorptionAt(material, k * fs / n, c));
      materialSpectra.set(material, response);
    }
    return response;
  };
  const measuredEars = (index: number) =>
    [0, 1].map((ear) => {
      const h = spectrum(hrir(data, index, ear), n);
      for (let k = 0; k <= n / 2; k++) {
        const re = h.re[k] * referenceEq.re[k] - h.im[k] * referenceEq.im[k];
        h.im[k] = h.re[k] * referenceEq.im[k] + h.im[k] * referenceEq.re[k];
        h.re[k] = re;
      }
      return h;
    });
  for (const speaker of sources.filter((s) => s.enabled)) {
    if (
      (component === "mains" && speaker.type === "sub") ||
      (component === "subs" && speaker.type !== "sub")
    )
      continue;
    let band = bands.get(speaker.type);
    if (!band) {
      const bandKey = `${speaker.type}:${c.crossover}:${fs}:${n}`;
      band = preparedBands.get(bandKey);
      if (!band) {
        band = sourceBand(speaker, c, fs, n);
        if (preparedBands.size >= 24) preparedBands.delete(preparedBands.keys().next().value!);
        preparedBands.set(bandKey, band);
      }
      bands.set(speaker.type, band);
    }
    for (const path of acousticPaths(speaker, p, c)) {
      const index = nearestHrtf(
        data,
        path.image[0] - p[0],
        path.image[1] - p[1],
        path.image[2] - p[2],
        c.yaw,
      );
      let ears = cache.get(index);
      if (!ears) {
        ears = measuredEars(index);
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(index, ears);
      }
      arrivals.push({
        speaker: speaker.id,
        direct: path.direct,
        seconds: path.delay,
        hrtfIndex: index,
        surfaces: path.surfaces,
      });
      const target = path.direct ? direct : early,
        angle = orientation(speaker, path),
        step = ((-2 * Math.PI * fs) / n) * path.delay,
        cr = Math.cos(step),
        ci = Math.sin(step);
      let pr = 1,
        pi = 0;
      const routes: number[] =
        speaker.type === "sub" && !c.stereoSubs
          ? [0, 1]
          : [
              speaker.channel === 2
                ? speaker.position[0] < 0
                  ? 0
                  : 1
                : speaker.channel,
            ];
      const routeGain = speaker.type === "sub" && !c.stereoSubs ? 0.5 : 1;
      const surfaceResponses = path.surfaces.map(materialResponse);
      const nearCrowd = Math.min(path.distance, Math.max(0,
        path.distance * (2.3 - p[1]) / Math.max(0.3, speaker.position[1] - p[1])));
      for (let k = 0; k <= n / 2; k++) {
        const f = (k * fs) / n;
        let magnitude = path.gain * routeGain;
        if (speaker.type !== "sub")
          magnitude *= Math.max(
            0.045,
            Math.exp((-Math.LN2 * angle * f * f) / (f * f + 450 * 450)),
          );
        for (const response of surfaceResponses) magnitude *= response[k];
        magnitude *= Math.exp((-c.crowd * nearCrowd * 0.009 * f) / (f + 1500));
        const ar = (band.re[k] * pr - band.im[k] * pi) * magnitude,
          ai = (band.re[k] * pi + band.im[k] * pr) * magnitude;
        for (let ear = 0; ear < 2; ear++) {
          const er = ears[ear].re[k],
            ei = ears[ear].im[k],
            rr = ar * er - ai * ei,
            ii = ar * ei + ai * er;
          for (const route of routes) {
            const channel = route * 2 + ear;
            target[channel].re[k] += rr;
            target[channel].im[k] += ii;
          }
        }
        const next = pr * cr - pi * ci;
        pi = pr * ci + pi * cr;
        pr = next;
      }
    }
  }
  const toTime = (a: ComplexArray[]) =>
    a.map((h) => realImpulse(h.re, h.im, length));
  const directTime = toTime(direct),
    earlyTime = toTime(early),
    lateTime = Array.from({ length: 4 }, () => new Float32Array(length));
  // Independent diffuse rays, each rendered through one measured direction. Band decays include escape.
  const decay = decayTimes(c);
  if (c.reverb > 0) {
    const start = Math.floor(acousticV3.tail.startSeconds * fs),
      baseRays = 6;
    const tailSpectra = arrays(n);
    for (let route = 0; route < 2; route++)
      for (let ray = 0; ray < baseRays; ray++) {
        let seed = acousticV3.tail.seed + route * 7919 + ray * 127;
        const noise = new Float64Array(n);
        let lpLow = 0,
          lpMid = 0;
        const aLow = 1 - Math.exp((-2 * Math.PI * 180) / fs),
          aMid = 1 - Math.exp((-2 * Math.PI * 2500) / fs);
        for (let i = start; i < length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          const value = seed / 2147483648;
          lpLow += aLow * (value - lpLow);
          lpMid += aMid * (value - lpMid);
          const t = (i - start) / fs,
            fade = Math.min(1, t / 0.025);
          noise[i] =
            fade *
            (lpLow * Math.exp((-6.907755 * t) / decay[0]) +
              (lpMid - lpLow) * Math.exp((-6.907755 * t) / decay[1]) +
              (value - lpMid) * 0.35 * Math.exp((-6.907755 * t) / decay[2]));
        }
        const spec = spectrum(noise, n),
          az = (ray / baseRays) * Math.PI * 2,
          idx = nearestHrtf(data, -Math.sin(az), 0.15, -Math.cos(az), c.yaw);
        let ears = cache.get(idx);
        if (!ears) {
          ears = measuredEars(idx);
          cache.set(idx, ears);
        }
        for (let k = 0; k <= n / 2; k++) {
          const f = (k * fs) / n,
            hp = (f * f) / (f * f + 180 * 180);
          for (let ear = 0; ear < 2; ear++) {
            tailSpectra[route * 2 + ear].re[k] +=
              (spec.re[k] * ears[ear].re[k] - spec.im[k] * ears[ear].im[k]) *
              hp;
            tailSpectra[route * 2 + ear].im[k] +=
              (spec.re[k] * ears[ear].im[k] + spec.im[k] * ears[ear].re[k]) *
              hp;
          }
        }
      }
    const temp = toTime(tailSpectra);
    const targetEnergy =
      acousticV3.tail.energyPerInput * 2 * (c.reverb / 0.16) ** 2;
    const g = Math.sqrt(targetEnergy / Math.max(1e-20, energy(temp)));
    for (let ch = 0; ch < 4; ch++)
      for (let i = start; i < length; i++) lateTime[ch][i] = temp[ch][i] * g;
  }
  const channels = Array.from({ length: 4 }, (_, ch) => {
    const result = new Float32Array(length);
    for (let i = 0; i < length; i++)
      result[i] =
        (component === "late"
          ? 0
          : component === "early"
            ? 0
            : directTime[ch][i]) +
        (component === "direct" || component === "late"
          ? 0
          : earlyTime[ch][i]) +
        (component === "full" || component === "late" ? lateTime[ch][i] : 0);
    return result;
  });
  const result: Brir = {
    sampleRate: fs,
    channels,
    metadata: {
      version: 3,
      position: p,
      yaw: c.yaw,
      component,
      kind: "hybrid: simulated PA/venue + measured HRTF",
      hrtf: "MIT KEMAR normal pinna · common diffuse-field reference",
      paths: arrivals.length,
      duration: length / fs,
      directEnergy: energy(directTime),
      earlyEnergy: energy(earlyTime),
      lateEnergy: energy(lateTime),
      decaySeconds: decay,
      generationMs: performance.now() - started,
      arrivals,
    },
  };
  if (withComponents)
    result.components = {
      direct: directTime,
      early: earlyTime,
      late: lateTime,
    };
  return result;
}
export function pinkPower(channels: Float32Array[], fs: number) {
  const n = nextPower(channels[0].length),
    spectra = channels.map((c) => spectrum(c, n));
  let sum = 0,
    weight = 0;
  for (
    let k = Math.ceil((30 * n) / fs);
    k < Math.min(n / 2, Math.floor((16000 * n) / fs));
    k++
  ) {
    const w = 1 / k;
    weight += w;
    for (const s of spectra) sum += (s.re[k] ** 2 + s.im[k] ** 2) * w;
  }
  return sum / (Math.max(1e-20, weight) * 2);
}
