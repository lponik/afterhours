import { describe, it, expect } from "vitest";
import {
  add,
  pressure,
  crossover,
  biquad,
  db,
  distance,
  speed,
  attenuation,
  response,
  paths,
  coverage,
  bounded,
} from "../src/simulation/model";
import {
  defaults,
  venue,
  materials,
  validateVenue,
} from "../src/venues/terrace";
describe("DSP and physical model", () => {
  it("LR4 sums flat with compatible phase at both sample rates", () => {
    for (const fs of [44100, 48000, 96000])
      for (const f of [20, 40, 80, 90, 100, 250, 1000, 10000]) {
        const lo = crossover(f, 90, fs),
          hi = crossover(f, 90, fs, true),
          sum = add(lo, hi);
        expect(db(Math.hypot(sum.re, sum.im))).toBeCloseTo(0, 7);
        const cross = lo.re * hi.im - lo.im * hi.re;
        expect(Math.abs(cross)).toBeLessThan(1e-9);
      }
  });
  it("has half magnitude per band at crossover", () => {
    for (const high of [false, true]) {
      const h = crossover(90, 90, 48000, high);
      expect(Math.hypot(h.re, h.im)).toBeCloseTo(0.5, 8);
    }
  });
  it("free field halves pressure each distance doubling", () => {
    expect(db(attenuation(20) / attenuation(10))).toBeCloseTo(-6.0206, 4);
    expect(attenuation(0)).toBe(1);
  });
  it("34.3 meters is 100 ms", () =>
    expect(distance([0, 0, 0], [34.3, 0, 0]) / speed).toBeCloseTo(0.1, 10));
  it("equal coherent sources reinforce and inverted phases cancel", () => {
    let h = add(pressure(1, 0, 60), pressure(1, 0, 60));
    expect(Math.hypot(h.re, h.im)).toBe(2);
    h = add(pressure(1, 0, 60), pressure(1, 1 / 120, 60));
    expect(Math.hypot(h.re, h.im)).toBeLessThan(1e-12);
  });
  it("image-source geometry uses mirrored physical boundaries", () => {
    const p = paths(venue.speakers[0], [0, 1.65, 1], defaults);
    expect(p).toHaveLength(5);
    expect(p[1].source[0]).toBe(-13);
    expect(p[1].delay).toBeCloseTo(distance([-13, 3, -10], [0, 1.65, 1]) / 343);
    expect(p.every((v) => v.delay > 0 && Number.isFinite(v.gain))).toBe(true);
  });
  it("crowd changes reflection high-frequency absorption", () => {
    const a = paths(venue.speakers[0], [0, 1.65, 1], { ...defaults, crowd: 0 }),
      b = paths(venue.speakers[0], [0, 1.65, 1], { ...defaults, crowd: 1 });
    expect(b[1].cutoff).toBeLessThan(a[1].cutoff);
    expect(materials.fabric[2]).toBeGreaterThan(materials.concrete[2]);
  });
  it("positions produce meaningful deterministic bass variation", () => {
    const values = venue.positions.map((p) => coverage(p.point, defaults, 60));
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(6);
    expect(coverage(venue.positions[0].point, defaults, 60)).toBe(
      coverage(venue.positions[0].point, defaults, 60),
    );
  });
  it("is finite across parameters and frequency range", () => {
    for (const fs of [44100, 48000])
      for (const p of venue.positions)
        for (const f of [20, 40, 90, 1000, 20000]) {
          const h = response(
            p.point,
            { ...defaults, crowd: 1, sub: 9, reflections: 1 },
            f,
            fs,
          );
          expect(Number.isFinite(h.re + h.im)).toBe(true);
          const b = biquad(f, 90, fs);
          expect(Number.isFinite(b.re + b.im)).toBe(true);
        }
  });
  it("bounds unsafe and nonfinite parameters", () => {
    const b = bounded({
      ...defaults,
      output: 100,
      input: Infinity,
      crossover: 0,
      sub: NaN,
    });
    expect(b.output).toBe(0);
    expect(b.input).toBe(-36);
    expect(b.crossover).toBe(60);
    expect(b.sub).toBe(-12);
  });
  it("validates venue data and unique speakers", () => {
    expect(validateVenue(venue)).toBe(venue);
    expect(() => validateVenue({ ...venue, width: 0 })).toThrow("dimensions");
    expect(() =>
      validateVenue({
        ...venue,
        speakers: [venue.speakers[0], venue.speakers[0]],
      }),
    ).toThrow("Duplicate");
  });
  it("stereo channels have symmetric on-axis and asymmetric off-axis responses", () => {
    const l = response(
        [0, 1.65, 0],
        { ...defaults, reflections: 0 },
        1000,
        48000,
        0,
      ),
      r = response(
        [0, 1.65, 0],
        { ...defaults, reflections: 0 },
        1000,
        48000,
        1,
      );
    expect(l.re).toBeCloseTo(r.re, 8);
    const a = response([-5, 1.65, -7], defaults, 1000, 48000, 0),
      b = response([-5, 1.65, -7], defaults, 1000, 48000, 1);
    expect(Math.hypot(a.re, a.im)).toBeGreaterThan(Math.hypot(b.re, b.im) * 2);
  });
});
