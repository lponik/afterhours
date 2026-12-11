import { it, expect } from "vitest";
import { silence, type Timeline, timelineAt } from "../src/production/music";
import { dropMarkers, withDropMarkers } from "../src/production/drop-markers";
const timeline: Timeline = {
  duration: 20,
  sampleRate: 48000,
  wave: [],
  frames: Array.from({ length: 201 }, (_, i) => ({
    ...silence(i / 10),
    dropId: i >= 100 ? 2 : i >= 50 ? 1 : 0,
    dropTime: i >= 100 ? 10 : i >= 50 ? 5 : -100,
    section: (i >= 100 && i < 124) || (i >= 50 && i < 74) ? "drop" : "groove",
  })),
};
it("extracts one marker per detected event", () =>
  expect(dropMarkers(timeline)).toEqual([5, 10]));
it("removes false drops from all lighting consumers and preserves the original", () => {
  const next = withDropMarkers(timeline, [10]);
  expect(dropMarkers(next)).toEqual([10]);
  expect(timelineAt(next, 5.2).dropId).toBe(0);
  expect(timelineAt(next, 5.2).section).not.toBe("drop");
  expect(timelineAt(next, 10.2).dropId).toBe(1);
  expect(dropMarkers(timeline)).toEqual([5, 10]);
});
it("moves markers and rebuilds sorted event IDs", () => {
  const next = withDropMarkers(timeline, [12, 5]);
  expect(dropMarkers(next)).toEqual([5, 12]);
  expect(timelineAt(next, 10.2).dropTime).toBe(5);
  expect(timelineAt(next, 12.1).dropTime).toBe(12);
});
it("supports removal of all events", () => {
  const next = withDropMarkers(timeline, []);
  expect(dropMarkers(next)).toEqual([]);
  expect(next.frames.every((f) => f.dropId === 0 && f.dropTime === -100)).toBe(
    true,
  );
});
