import { timelineAt, type Timeline } from "./music";
import { indexStructure } from "./structure";
export function dropMarkers(timeline: Timeline): number[] {
  const times: number[] = [];
  let last = 0;
  for (const f of timeline.frames)
    if (f.dropId > last) {
      last = f.dropId;
      if (
        f.dropTime >= 0 &&
        f.dropTime <= timeline.duration &&
        !times.includes(f.dropTime)
      )
        times.push(f.dropTime);
    }
  return times.sort((a, b) => a - b);
}
/** Rebuild event IDs after an edit; all consumers see the same immutable timeline. */
export function withDropMarkers(timeline: Timeline, times: number[]): Timeline {
  const markers = [
    ...new Set(
      times
        .filter(Number.isFinite)
        .map((t) => Math.max(0, Math.min(timeline.duration, t))),
    ),
  ].sort((a, b) => a - b);
  let index = 0;
  const frames = timeline.frames.map((f) => {
    while (index < markers.length && markers[index] <= f.time) index++;
    const dropTime = index ? markers[index - 1] : -100;
    return {
      ...f,
      dropId: index,
      dropTime,
      confidence: f.time - dropTime >= 0 && f.time - dropTime < 2.4 ? Math.max(.9, f.confidence) : f.confidence,
      section:
        f.time - dropTime >= 0 && f.time - dropTime < 2.4
          ? ("drop" as const)
          : f.section === "drop"
            ? ("high-energy" as const)
            : f.section,
    };
  });
  return { ...timeline, frames, structure: indexStructure(frames) };
}
export { timelineAt };
