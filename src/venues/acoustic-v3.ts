import {
  venue,
  materials,
  type Speaker,
  type Vec,
  type Settings,
} from "./terrace";
export const acousticV3 = {
  id: "palma-v3-1",
  modelVersion: 3,
  source: "assumed venue and PA; measured MIT KEMAR HRTF",
  coordinates: "meters; +x right, +y up, -z front",
  geometry: {
    width: venue.width,
    depth: venue.depth,
    height: venue.height,
    wallHeight: 4,
    openRoof: true,
    openRear: true,
  },
  pa: {
    name: "Generic 90 × 60 professional point-source system",
    horizontalCoverage: 90,
    verticalCoverage: 60,
    subsonicHz: 25,
    highRollOffHz: 18000,
    crossoverHz: 90,
    polarity: 1,
    driverAlignmentSeconds: 0,
    description:
      "Manufacturer-informed bandwidth/coverage class; no measured manufacturer transfer functions",
  },
  tail: {
    duration: 1.05,
    startSeconds: 0.085,
    energyPerInput: 0.000025,
    seed: 1977,
  },
  boundaries: venue.boundaries,
  speakers: venue.speakers,
  positions: venue.positions,
  materials,
};
export function alignmentDelay(s: Speaker) {
  if (s.type !== "sub") return 0;
  const p = venue.positions.find((p) => p.id === "center")!.point;
  const mean = (sources: Speaker[]) =>
    sources.reduce(
      (sum, s) => sum + Math.hypot(...s.position.map((x, i) => x - p[i])),
      0,
    ) / sources.length;
  return Math.max(
    0,
    (mean(venue.speakers.filter((s) => s.enabled && s.type === "main")) -
      mean(venue.speakers.filter((s) => s.enabled && s.type === "sub"))) /
      343,
  );
}
export function absorptionAt(
  material: keyof typeof materials,
  f: number,
  c: Settings,
) {
  const bands = materials[material],
    freq = [80, 1000, 8000];
  let a: number;
  if (f <= 80) a = bands[0];
  else if (f >= 8000) a = bands[2];
  else {
    const i = f < 1000 ? 0 : 1,
      t = Math.log(f / freq[i]) / Math.log(freq[i + 1] / freq[i]);
    a = bands[i] * (1 - t) + bands[i + 1] * t;
  }
  return Math.min(0.98, Math.max(0, 1 - (1 - a) * (1 - c.absorption * 0.55)));
}
export function decayTimes(
  c: Settings,
  enclosed = false,
): [number, number, number] {
  const g = acousticV3.geometry,
    volume = g.width * g.depth * g.height,
    floor = g.width * g.depth,
    side = 2 * g.depth * g.wallHeight,
    front = g.width * g.wallHeight,
    total = 2 * floor + 2 * g.depth * g.height + 2 * g.width * g.height,
    open = enclosed
      ? 0
      : floor +
        g.width * g.height +
        2 * g.depth * (g.height - g.wallHeight) +
        g.width * (g.height - g.wallHeight),
    mfp = (4 * volume) / total;
  return [80, 1000, 8000].map((f) => {
    const crowd =
      absorptionAt("crowd", f, { ...c, absorption: 0 }) *
      c.crowd *
      floor *
      0.65;
    let loss =
      open +
      floor * absorptionAt("concrete", f, c) +
      side *
        0.5 *
        (absorptionAt("concrete", f, c) + absorptionAt("brick", f, c)) +
      front * absorptionAt("wood", f, c) +
      crowd;
    if (enclosed)
      loss +=
        floor * absorptionAt("concrete", f, c) +
        g.width * g.height * absorptionAt("wood", f, c);
    const survival = Math.max(0.015, 1 - Math.min(total * 0.985, loss) / total);
    return Math.min(
      enclosed ? 3 : 1,
      (13.81551056 * mfp) / 343 / -Math.log(survival),
    );
  }) as [number, number, number];
}
export interface AcousticPath {
  image: Vec;
  distance: number;
  delay: number;
  gain: number;
  surfaces: (keyof typeof materials)[];
  departure: Vec;
  direct: boolean;
  sourceId: string;
}
function reflect(v: Vec, axis: number, value: number): Vec {
  const p = [...v] as Vec;
  p[axis] = 2 * value - p[axis];
  return p;
}
function inside(v: Vec, axis: number) {
  const g = acousticV3.geometry;
  const epsilon = 1e-5;
  if (axis !== 0 && Math.abs(v[0]) > g.width / 2 + epsilon) return false;
  if (axis !== 2 && Math.abs(v[2]) > g.depth / 2 + epsilon) return false;
  if (axis !== 1 && (v[1] < -epsilon || v[1] > g.wallHeight + epsilon))
    return false;
  return true;
}
export function acousticPaths(s: Speaker, p: Vec, c: Settings): AcousticPath[] {
  const boundaries = venue.boundaries;
  const sequences: number[][] = [
    [],
    ...boundaries.map((_, i) => [i]),
    [2, 0],
    [2, 1],
    [2, 3],
  ];
  const out: AcousticPath[] = [];
  for (const sequence of sequences) {
    let image = s.position;
    const images: Vec[] = [s.position];
    for (const index of sequence) {
      const b = boundaries[index];
      image = reflect(image, b.axis, b.value);
      images.push(image);
    }
    let target = p;
    let firstHit: Vec | undefined;
    let valid = true;
    for (let j = sequence.length - 1; j >= 0; j--) {
      const b = boundaries[sequence[j]],
        from = images[j + 1],
        den = target[b.axis] - from[b.axis];
      if (Math.abs(den) < 1e-8) {
        valid = false;
        break;
      }
      const t = (b.value - from[b.axis]) / den;
      if (t <= 0 || t >= 1) {
        valid = false;
        break;
      }
      const hit = from.map((v, i) => v + t * (target[i] - v)) as Vec;
      if (!inside(hit, b.axis)) {
        valid = false;
        break;
      }
      target = hit;
      firstHit = hit;
    }
    if (!valid) continue;
    const d = Math.hypot(...image.map((v, i) => v - p[i]));
    out.push({
      image,
      distance: d,
      delay:
        d / 343 +
        s.delay +
        alignmentDelay(s) +
        acousticV3.pa.driverAlignmentSeconds,
      gain:
        ((s.gain * s.polarity) / Math.max(1, d)) *
        (s.type === "sub" ? 10 ** (c.sub / 20) : 1) *
        c.reflections ** sequence.length,
      surfaces: sequence.map((i) => boundaries[i].material),
      departure: (firstHit || p).map((v, i) => v - s.position[i]) as Vec,
      direct: sequence.length === 0,
      sourceId: s.id,
    });
  }
  return out;
}
