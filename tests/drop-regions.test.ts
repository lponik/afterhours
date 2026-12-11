import { it, expect } from "vitest";
import { silence, type Timeline, timelineAt } from "../src/production/music";
import {
  inferDropRegions,
  withDropRegions,
  normalizeRegions,
} from "../src/production/drop-regions";
const t: Timeline = {
  duration: 60,
  sampleRate: 48000,
  wave: [],
  frames: Array.from({ length: 601 }, (_, i) => ({
    ...silence(i / 10),
    rms: 0.1,
    confidence: 0.9,
    dropId: i >= 100 ? 1 : 0,
    dropTime: i >= 100 ? 10 : -100,
    section: i >= 300 ? "breakdown" : i >= 100 ? "high-energy" : "groove",
  })),
};
it("infers continuous high energy until the next quiet section", () =>
  expect(inferDropRegions(t)).toEqual([
    { id: "detected-0-10", start: 10, end: 30 },
  ]));
it("honors edited ends and exposes no drop outside a region", () => {
  const next = withDropRegions(t, [{ id: "manual", start: 12, end: 20 }]);
  expect(timelineAt(next, 13).section).toBe("drop");
  expect(timelineAt(next, 17).section).toBe("high-energy");
  expect(timelineAt(next, 21).section).toBe("groove");
  expect(timelineAt(next, 21).dropTime).toBe(-100);
});
it("removing all regions cannot regenerate inferred ones", () => {
  const next = withDropRegions(t, []);
  expect(next.dropRegions).toEqual([]);
  expect(next.frames.every((f) => f.dropId === 0)).toBe(true);
});
it("clips regions to the file and prevents overlaps", () => {
  expect(
    normalizeRegions(
      [
        { id: "a", start: -2, end: 15 },
        { id: "b", start: 10, end: 100 },
      ],
      60,
    ),
  ).toEqual([
    { id: "a", start: 0, end: 15 },
    { id: "b", start: 15, end: 60 },
  ]);
});
