import { syntheticStructure } from "../src/production/testSignal";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  MusicalTracker,
  SpectralExtractor,
  silence,
  timelineAt,
  type Features,
  type MusicState,
} from "../src/production/music";
import { ProductionDirector } from "../src/production/director";
import {
  applyPreset,
  presetNames,
  productionDefaults,
} from "../src/production/presets";
import { dancePose } from "../src/production/crowd";
import { beamTarget } from "../src/production/patterns";
import { patterns } from "../src/production/presets";
import { response, amp, db } from "../src/simulation/model";
import { defaults, venue, type Vec } from "../src/venues/terrace";
function fixtures(
  kind:
    "steady" | "structured" | "syncopated" | "jump" | "quiet" | "compressed",
  scale = 1,
) {
  const tracker = new MusicalTracker(),
    frames: MusicState[] = [];
  for (let i = 0; i < 1000; i++) {
    const t = i * 0.04,
      phase = t % 0.5;
    let kick = phase < 0.08;
    if (kind === "syncopated")
      kick =
        t % 2 < 0.08 ||
        (t % 2 > 0.74 && t % 2 < 0.82) ||
        (t % 2 > 1.49 && t % 2 < 1.57);
    const gap = kind === "structured" && t >= 12 && t < 20;
    const level =
      (kind === "quiet" ? 0.001 : 1) *
      scale *
      (kind === "jump" && t > 12 ? 2 : 1);
    const rms =
      kind === "compressed"
        ? 0.12
        : gap
          ? 0.03 + (t > 16 ? (t - 16) * 0.008 : 0)
          : 0.07 + (kick ? 0.09 : 0);
    const f: Features = {
      time: t,
      rms: rms * level,
      peak: rms * 2 * level,
      sub: (gap ? 0.003 : kick ? 0.12 : 0.03) * level,
      bass: (gap ? 0.004 : kick ? 0.15 : 0.04) * level,
      mid: 0.03 * level,
      high: (gap ? 0.03 + Math.max(0, t - 15) * 0.04 : 0.025) * level,
      flux: (kick ? 0.12 : 0.003) * level,
      density: gap ? 0.08 : 0.2,
    };
    frames.push({ ...tracker.update(f) });
  }
  return frames;
}
function events(frames: MusicState[]) {
  return frames.filter((f, i) => i > 0 && f.dropId > frames[i - 1].dropId);
}
describe("causal musical intelligence", () => {
  it("extracts a real synthetic PCM breakdown and one sustained drop", () => {
    const samples = syntheticStructure(),
      extractor = new SpectralExtractor(),
      tracker = new MusicalTracker(),
      block = new Float32Array(2048);
    const frames: MusicState[] = [];
    for (let offset = 0; offset < samples.length; offset += 882) {
      block.fill(0);
      block.set(
        samples.subarray(Math.max(0, offset - 2048), offset),
        Math.max(0, 2048 - offset),
      );
      frames.push({
        ...tracker.update(extractor.analyze(block, 22050, offset / 22050)),
      });
    }
    expect(frames.some((f) => f.section === "breakdown")).toBe(true);
    expect(frames.some((f) => f.section === "build-up")).toBe(true);
    expect(events(frames)).toHaveLength(1);
    expect(events(frames)[0].time).toBeCloseTo(20.36, 1);
    expect(events(frames)[0].bpm).toBeGreaterThan(110);
    expect(events(frames)[0].bpm).toBeLessThan(130);
  });

  it("repeated four-on-floor kicks do not continually trigger drops", () => {
    const frames = fixtures("steady");
    expect(events(frames)).toHaveLength(0);
    expect(frames.at(-1)!.bpm).toBeGreaterThan(110);
    expect(frames.at(-1)!.bpm).toBeLessThan(130);
  });
  it("breakdown then sustained bass return produces one drop, with buildup", () => {
    const frames = fixtures("structured");
    expect(frames.some((f) => f.section === "breakdown")).toBe(true);
    expect(frames.some((f) => f.section === "build-up")).toBe(true);
    const drops = events(frames);
    expect(drops).toHaveLength(1);
    expect(drops[0].time).toBeGreaterThanOrEqual(20);
    expect(drops[0].time).toBeLessThan(21);
  });
  it("normalizes quiet and unmastered tracks without changing event count", () => {
    const quiet = fixtures("structured", 0.02),
      loud = fixtures("structured", 2);
    expect(events(quiet)).toHaveLength(events(loud).length);
    expect(quiet.at(-1)!.energy).toBeCloseTo(loud.at(-1)!.energy, 3);
  });
  it("isolated energy jump, syncopated rhythms and compressed music do not invent drops", () => {
    for (const kind of ["jump", "syncopated", "compressed"] as const)
      expect(events(fixtures(kind))).toHaveLength(0);
  });
  it("quiet intros remain finite and causal without future buffers", () => {
    for (const f of fixtures("quiet"))
      expect(
        [f.energy, f.beatConfidence, f.beatPhase, f.tension].every(
          Number.isFinite,
        ),
      ).toBe(true);
  });
  it("seeking/backward clock reset clears previous drop history", () => {
    const tracker = new MusicalTracker();
    for (const f of fixtures("structured")) tracker.update(f);
    const reset = tracker.update({ ...silence(), time: 0 });
    expect(reset.dropId).toBe(0);
    expect(reset.bpm).toBeNull();
  });
  it("actual PCM FFT distinguishes sub, bass and high bands", () => {
    const extractor = new SpectralExtractor(),
      samples = new Float32Array(2048);
    for (let i = 0; i < 2048; i++)
      samples[i] = Math.sin((2 * Math.PI * 43 * i) / 22050) * 0.2;
    const sub = extractor.analyze(samples, 22050, 0);
    expect(sub.sub).toBeGreaterThan(sub.high * 20);
    for (let i = 0; i < 2048; i++)
      samples[i] = Math.sin((2 * Math.PI * 4000 * i) / 22050) * 0.2;
    const high = extractor.analyze(samples, 22050, 0.1);
    expect(high.high).toBeGreaterThan(high.sub * 20);
    expect(high.rms).toBeCloseTo(0.2 / Math.SQRT2, 2);
  });
  it("does not trigger a drop during an unconfirmed single restored kick", () => {
    const tracker = new MusicalTracker();
    let max = 0;
    for (const f of fixtures("structured")) {
      if (f.time >= 20 && f.time < 22) {
        f.sub = f.time < 20.08 ? 0.2 : 0.002;
        f.bass = f.time < 20.08 ? 0.2 : 0.002;
      }
      if (f.time >= 22) break;
      max = Math.max(max, tracker.update(f).dropId);
    }
    expect(max).toBe(0);
  });
});
describe("coordinated production", () => {
  it("drop changes pattern and screens and raises selected dancers", () => {
    const d = new ProductionDirector();
    d.music = {
      ...silence(20),
      rms: 0.1,
      energy: 0.8,
      section: "drop",
      confidence: 0.9,
      dropTime: 20,
      dropId: 1,
    };
    for (let i = 0; i < 30; i++) d.update(0.016);
    expect(d.state.pattern).toBe(d.sequencer.state.pattern);
    expect(d.state.visual).not.toBe(0);
    const pose = { bob: 0, lean: 0, step: 0, arms: 0, nod: 0, state: "" };
    d.music.time = 20.8;
    const states = Array.from({ length: 12 }, (_, i) => ({
      ...dancePose(i, d.state, 10, 1, pose),
    }));
    expect(states.some((p) => p.state === "jump")).toBe(true);
    expect(states.some((p) => p.state === "arms raised")).toBe(true);
    d.music.time = 24;
    expect(dancePose(0, d.state, 14, 1, pose).state).not.toBe("jump");
  });
  it("breakdown restrains scene, and all five curated presets select distinct behavior", () => {
    const results = presetNames.map((name) => {
      const d = new ProductionDirector();
      d.settings = applyPreset(name, productionDefaults);
      d.music = { ...silence(5), rms: 0.1, energy: 0.7, section: "groove" };
      return `${d.update(1).pattern}/${d.state.motion}/${d.state.visual}`;
    });
    expect(new Set(results).size).toBeGreaterThanOrEqual(5);
    const d = new ProductionDirector();
    d.music = { ...silence(), rms: 0.1, energy: 0.7, section: "breakdown" };
    for (let i = 0; i < 100; i++) d.update(0.04);
    expect(d.state.intensity).toBeLessThan(0.4);
  });
  it("timeline resynchronizes seeking/looping and only known file data anticipates events", () => {
    const frames = fixtures("structured");
    const timeline = { frames, duration: 40, wave: [], sampleRate: 22050 };
    expect(timelineAt(timeline, 25).time).toBeCloseTo(25, 1);
    const d = new ProductionDirector();
    d.reset("file");
    d.timeline = timeline;
    d.sample(18, true);
    expect(d.update(0.04).anticipation).toBeGreaterThan(0.3);
    d.sample(21, true);
    expect(d.update(0.04).impact).toBeLessThan(0.05);
    d.sample(2, true);
    expect(d.music.dropId).toBe(0);
    d.reset("live");
    d.music = { ...silence(18), rms: 0.1 };
    expect(d.update(0.04).anticipation).toBe(0);
  });
  it("all laser patterns stay finite and above attendee heads", () => {
    const out: Vec = [0, 0, 0];
    for (const pattern of patterns)
      for (let i = 0; i < 20; i++) {
        beamTarget(out, pattern, i / 19, 10, 1, 1);
        expect(out.every(Number.isFinite)).toBe(true);
        expect(out[1]).toBeGreaterThan(2.5);
      }
  });
});
describe("V1 acoustic regression", () => {
  it("preserves every captured position response and source graph", () => {
    const baseline = JSON.parse(
      readFileSync(
        new URL("../docs/v1-baseline.json", import.meta.url),
        "utf8",
      ),
    );
    for (const p of venue.positions)
      for (const [i, f] of baseline.frequencies.entries()) {
        const h = response(p.point, defaults, f, 48000),
          old = baseline.positions[p.id][i];
        expect(h.re).toBe(old.re);
        expect(h.im).toBe(old.im);
      }
    const build = readFileSync(
      new URL("../src/audio/engine-v2-snapshot.txt", import.meta.url),
      "utf8",
    )
      .split("  build(s: Settings")[1]
      .split("  stopLive()")[0];
    expect(createHash("sha256").update(build).digest("hex")).toBe(
      baseline.graphHash,
    );
  });
  it("historical V2 fixed trim is frequency/position independent", () => {
    const legacyTrim = 1.5;
    expect(db(amp(legacyTrim))).toBeCloseTo(1.5, 10);
    for (const p of venue.positions) {
      const h = response(p.point, defaults, 60);
      const boosted = Math.hypot(h.re, h.im) * amp(legacyTrim);
      expect(db(boosted / Math.hypot(h.re, h.im))).toBeCloseTo(1.5, 10);
    }
    expect(defaults.match).toBe(false);
  });
});
