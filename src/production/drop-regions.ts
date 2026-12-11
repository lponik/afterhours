import { indexStructure } from "./structure";
import { type Timeline } from "./music";
import { dropMarkers, withDropMarkers } from "./drop-markers";
export interface DropRegion {
  id: string;
  start: number;
  end: number;
}
export function inferDropRegions(t: Timeline): DropRegion[] {
  const starts = dropMarkers(t),
    out: DropRegion[] = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i],
      limit = starts[i + 1] ?? t.duration;
    const quiet = t.frames.find(
      (f) =>
        f.time >= start + 4 &&
        f.time < limit &&
        f.confidence > 0.4 &&
        ["breakdown", "build-up", "outro", "intro"].includes(f.section),
    );
    out.push({
      id: `detected-${i}-${start}`,
      start,
      end: quiet?.time ?? limit,
    });
  }
  // Sustained high-energy classifications can also form regions without a detected impact.
  let run: number | null = null;
  for (let i = 0; i <= t.frames.length; i++) {
    const f = t.frames[i],
      high =
        f &&
        f.confidence > 0.4 &&
        (f.section === "high-energy" || f.section === "drop");
    if (high && run === null) run = f.time;
    if (!high && run !== null) {
      const end = f?.time ?? t.duration;
      if (end - run >= 4 && !out.some((r) => run! < r.end && end > r.start))
        out.push({ id: `energy-${run}`, start: run, end });
      run = null;
    }
  }
  return normalizeRegions(out, t.duration);
}
export function normalizeRegions(
  regions: DropRegion[],
  duration: number,
): DropRegion[] {
  const out: DropRegion[] = [];
  for (const r of [...regions]
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end))
    .sort((a, b) => a.start - b.start)) {
    const start = Math.max(
        out.at(-1)?.end ?? 0,
        Math.min(duration, Math.max(0, r.start)),
      ),
      end = Math.max(0, Math.min(duration, r.end));
    if (end - start >= 0.25) out.push({ ...r, start, end });
  }
  return out;
}
export function withDropRegions(t: Timeline, regions: DropRegion[]): Timeline {
  const clean = normalizeRegions(regions, t.duration);
  const base = withDropMarkers(
    t,
    clean.map((r) => r.start),
  );
  const frames = base.frames.map((f) => {
    const region = clean.find((r) => f.time >= r.start && f.time < r.end);
    return {
      ...f,
      dropTime: region?.start ?? -100,
      confidence: region ? Math.max(0.9, f.confidence) : f.confidence,
      section: region
        ? f.time - region.start < 2.4
          ? ("drop" as const)
          : ("high-energy" as const)
        : f.section === "drop" || f.section === "high-energy"
          ? ("groove" as const)
          : f.section,
    };
  });
  return {
    ...base,
    frames,
    structure: indexStructure(frames),
    dropRegions: clean,
  };
}
export const regionsFor = (t: Timeline) => t.dropRegions ?? inferDropRegions(t);
