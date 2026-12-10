import {
  venue,
  materials,
  type Vec,
  type Speaker,
  type Settings,
} from "../venues/terrace";
export const speed = 343;
export const db = (v: number) => 20 * Math.log10(Math.max(1e-9, v));
export const amp = (d: number) => 10 ** (d / 20);
export const distance = (a: Vec, b: Vec) =>
  Math.hypot(...a.map((v, i) => v - b[i]));
export const attenuation = (d: number) => 1 / Math.max(1, d);
export type Complex = { re: number; im: number };
export const mul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
export const add = (a: Complex, b: Complex): Complex => ({
  re: a.re + b.re,
  im: a.im + b.im,
});
export const pressure = (gain: number, delay: number, f: number): Complex => ({
  re: gain * Math.cos(-2 * Math.PI * f * delay),
  im: gain * Math.sin(-2 * Math.PI * f * delay),
});
export interface Path {
  source: Vec;
  delay: number;
  gain: number;
  cutoff: number;
  reflection: boolean;
}
export function paths(s: Speaker, p: Vec, c: Settings): Path[] {
  const d = distance(s.position, p);
  const cos = s.orientation.reduce(
    (a, v, i) => a + (v * (p[i] - s.position[i])) / Math.max(0.01, d),
    0,
  );
  const cutoff =
    s.type === "sub"
      ? 18000
      : Math.max(
          650,
          18000 * (0.12 + 0.88 * Math.max(0, cos) ** 2) * (1 - 0.5 * c.crowd),
        );
  const gain =
    s.gain * s.polarity * attenuation(d) * (s.type === "sub" ? amp(c.sub) : 1);
  const direct = {
    source: s.position,
    delay: d / speed + s.delay,
    gain,
    cutoff,
    reflection: false,
  };
  return [
    direct,
    ...venue.boundaries.map((b) => {
      const image = [...s.position] as Vec;
      image[b.axis] = 2 * b.value - image[b.axis];
      const len = distance(image, p);
      const absorption = materials[b.material];
      const r = Math.sqrt((1 - absorption[0]) * (1 - c.absorption * 0.7));
      return {
        source: image,
        delay: len / speed + s.delay,
        gain:
          s.gain *
          s.polarity *
          attenuation(len) *
          r *
          c.reflections *
          (s.type === "sub" ? amp(c.sub) : 1),
        cutoff: Math.max(
          350,
          6500 *
            (1 - absorption[2]) *
            (1 - 0.75 * c.crowd) *
            (1 - c.absorption * 0.7),
        ),
        reflection: true,
      };
    }),
  ];
}
// RBJ Butterworth biquad, identical to Web Audio Q=1/sqrt(2) converted to dB.
export function biquad(
  f: number,
  fc: number,
  fs: number,
  high = false,
): Complex {
  const w = (2 * Math.PI * fc) / fs,
    c = Math.cos(w),
    a = Math.sin(w) / Math.SQRT2;
  const b0 = (high ? 1 + c : 1 - c) / 2,
    b1 = high ? -(1 + c) : 1 - c,
    b2 = b0;
  const z = pressure(1, 1 / fs, f),
    z2 = mul(z, z);
  const num = { re: b0 + b1 * z.re + b2 * z2.re, im: b1 * z.im + b2 * z2.im };
  const den = {
    re: 1 + a - 2 * c * z.re + (1 - a) * z2.re,
    im: -2 * c * z.im + (1 - a) * z2.im,
  };
  const norm = den.re ** 2 + den.im ** 2;
  return {
    re: (num.re * den.re + num.im * den.im) / norm,
    im: (num.im * den.re - num.re * den.im) / norm,
  };
}
export function crossover(f: number, fc: number, fs: number, high = false) {
  const h = biquad(f, fc, fs, high);
  return mul(h, h);
}
export function pathResponse(path: Path, f: number, fs: number) {
  return mul(
    pressure(path.gain, path.delay, f),
    biquad(f, Math.min(path.cutoff, fs * 0.45), fs),
  );
}
export function response(
  p: Vec,
  c: Settings,
  f: number,
  fs = 48000,
  channel: 0 | 1 | 2 = 2,
): Complex {
  let total = { re: 0, im: 0 };
  for (const s of venue.speakers.filter((s) => s.enabled)) {
    if (channel !== 2 && s.type !== "sub" && s.channel !== channel) continue;
    let h = { re: 0, im: 0 };
    for (const path of paths(s, p, c)) h = add(h, pathResponse(path, f, fs));
    h = mul(h, crossover(f, c.crossover, fs, s.type !== "sub"));
    if (s.type === "sub") h = mul(h, biquad(f, 28, fs, true));
    const scale = s.type === "sub" && channel !== 2 ? 0.5 : 1;
    total = add(total, { re: h.re * scale, im: h.im * scale });
  }
  return total;
}
export function coverage(p: Vec, c: Settings, f: number, fs = 48000) {
  if (f > 0) {
    const h = response(p, c, f, fs);
    return db(Math.hypot(h.re, h.im));
  }
  let power = 0;
  for (const hz of [40, 60, 80, 125, 250, 500, 1000, 2000, 4000]) {
    const l = response(p, c, hz, fs, 0),
      r = response(p, c, hz, fs, 1);
    power += l.re * l.re + l.im * l.im + r.re * r.re + r.im * r.im;
  }
  return 10 * Math.log10(Math.max(1e-9, power / 9));
}
export function bounded(c: Settings): Settings {
  const clamp = (v: number, a: number, b: number) =>
    Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
  return {
    ...c,
    engineVersion: c.engineVersion === "v2" ? "v2" : "v3",
    isolation: ["full", "direct", "early", "late", "mains", "subs"].includes(
      c.isolation,
    )
      ? c.isolation
      : "full",
    clubTrim: clamp(c.clubTrim, 0, 3),
    crowd: clamp(c.crowd, 0, 1),
    absorption: clamp(c.absorption, 0, 1),
    reflections: clamp(c.reflections, 0, 1),
    reverb: clamp(c.reverb, 0, 0.5),
    crossover: clamp(c.crossover, 60, 140),
    sub: clamp(c.sub, -12, 9),
    drive: clamp(c.drive, 0, 1),
    input: clamp(c.input, -36, 12),
    output: clamp(c.output, -60, 0),
    wet: clamp(c.wet, 0, 1),
    yaw: clamp(c.yaw, -180, 180),
  };
}
