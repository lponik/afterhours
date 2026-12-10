import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { ProductionDirector } from "../src/production/director";
import { cueFamilies, presetNames } from "../src/production/presets";
import { dancePose } from "../src/production/crowd";
describe("persistent production", () => {
  it("provides five curated families with eight distinct cues", () => {
    expect(presetNames).toHaveLength(5);
    for (const n of presetNames) expect(new Set(cueFamilies[n]).size).toBe(8);
  });
  it("retains animation time when sources change", () => {
    const d = new ProductionDirector();
    d.update(0.05);
    const t = d.elapsed,
      b = d.danceBeat;
    d.reset("file");
    expect(d.elapsed).toBe(t);
    expect(d.danceBeat).toBe(b);
  });
  it("keeps crowd phase independent of tempo estimator jumps", () => {
    const d = new ProductionDirector();
    const out = { bob: 0, lean: 0, step: 0, arms: 0, nod: 0, state: "" };
    d.state.music.rms = 0.1;
    d.state.music.section = "groove";
    dancePose(1, d.state, 2, 1, out, 10.25);
    const before = { ...out };
    d.state.music.bpm = 180;
    d.state.music.beat = 400;
    dancePose(1, d.state, 2, 1, out, 10.25);
    expect(out).toEqual(before);
  });
  it("uses stable crowd capacity and physical beam history slots", () => {
    const crowd = readFileSync("src/scene/Crowd.tsx", "utf8");
    expect(crowd).not.toContain("key={`${part}:${count}`}");
    expect(crowd).toContain("undefined, undefined, 310");
    expect(readFileSync("src/scene/Production.tsx", "utf8")).toContain(
      "(actual * 40 + j) * 3",
    );
  });
});
