export type Vec = [number, number, number];
export interface Speaker {
  id: string;
  position: Vec;
  orientation: Vec;
  type: "main" | "sub" | "fill";
  channel: 0 | 1 | 2;
  gain: number;
  polarity: 1 | -1;
  delay: number;
  enabled: boolean;
}
export interface Position {
  id: string;
  name: string;
  point: Vec;
  description: string;
}
export interface Settings {
  engineVersion: "v3" | "v2";
  isolation: "full" | "direct" | "early" | "late" | "mains" | "subs";
  clubTrim: number;
  crowd: number;
  absorption: number;
  reflections: number;
  reverb: number;
  sub: number;
  crossover: number;
  yaw: number;
  drive: number;
  wet: number;
  output: number;
  input: number;
  mute: boolean;
  dry: boolean;
  match: boolean;
  stereoSubs: boolean;
}
export const defaults: Settings = {
  engineVersion: "v3",
  isolation: "full",
  clubTrim: 0,
  crowd: 0.55,
  absorption: 0.3,
  reflections: 0.45,
  reverb: 0.16,
  sub: 0,
  crossover: 90,
  yaw: 0,
  drive: 0,
  wet: 1,
  output: -22,
  input: 0,
  mute: false,
  dry: false,
  match: false,
  stereoSubs: false,
};
export const materials = {
  concrete: [0.02, 0.04, 0.07],
  brick: [0.03, 0.05, 0.1],
  glass: [0.1, 0.04, 0.03],
  metal: [0.02, 0.03, 0.04],
  wood: [0.15, 0.1, 0.08],
  fabric: [0.08, 0.4, 0.7],
  crowd: [0.12, 0.45, 0.7],
  open: [1, 1, 1],
} as const;
export const venue = {
  id: "palma-terrace",
  name: "Palma Terrace",
  width: 18,
  depth: 28,
  height: 6,
  metadata: "Original fictional semi-open terrace · assumed geometry",
  boundaries: [
    { axis: 0 as const, value: -9, material: "concrete" as const },
    { axis: 0 as const, value: 9, material: "brick" as const },
    { axis: 1 as const, value: 0, material: "concrete" as const },
    { axis: 2 as const, value: -14, material: "wood" as const },
  ],
  speakers: [
    {
      id: "main-l",
      position: [-5, 3, -10],
      orientation: [0, 0, 1],
      type: "main",
      channel: 0,
      gain: 1,
      polarity: 1,
      delay: 0,
      enabled: true,
    },
    {
      id: "main-r",
      position: [5, 3, -10],
      orientation: [0, 0, 1],
      type: "main",
      channel: 1,
      gain: 1,
      polarity: 1,
      delay: 0,
      enabled: true,
    },
    ...[-3, -1, 1, 3].map((x, i) => ({
      id: `sub-${i}`,
      position: [x, 0.6, -10] as Vec,
      orientation: [0, 0, 1] as Vec,
      type: "sub" as const,
      channel: 2 as const,
      gain: 0.5,
      polarity: 1 as const,
      delay: 0,
      enabled: true,
    })),
    {
      id: "fill-l",
      position: [-7, 3, 8],
      orientation: [0, 0, -1],
      type: "fill",
      channel: 0,
      gain: 0.22,
      polarity: 1,
      delay: 0.025,
      enabled: false,
    },
    {
      id: "fill-r",
      position: [7, 3, 8],
      orientation: [0, 0, -1],
      type: "fill",
      channel: 1,
      gain: 0.22,
      polarity: 1,
      delay: 0.025,
      enabled: false,
    },
  ] satisfies Speaker[],
  positions: [
    {
      id: "front",
      name: "Front center",
      point: [0, 1.65, -5],
      description: "In the pressure zone. Direct, physical, immediate.",
    },
    {
      id: "left-stack",
      name: "Left stack",
      point: [-5, 1.65, -7],
      description: "Close to the left main. Strong channel dominance.",
    },
    {
      id: "right-stack",
      name: "Right stack",
      point: [5, 1.65, -7],
      description:
        "Close to the right main. Hear the stereo perspective shift.",
    },
    {
      id: "center",
      name: "Dance floor",
      point: [0, 1.65, 1],
      description: "The reference position. A balanced view of the system.",
    },
    {
      id: "left-wall",
      name: "Left wall",
      point: [-7.5, 1.65, 2],
      description: "Boundary reinforcement meets off-axis high frequencies.",
    },
    {
      id: "right-wall",
      name: "Right wall",
      point: [7.5, 1.65, 2],
      description: "Brick reflections and asymmetric source arrival.",
    },
    {
      id: "rear",
      name: "Rear floor",
      point: [0, 1.65, 11],
      description: "Less direct energy, more room. Open air behind you.",
    },
    {
      id: "booth",
      name: "DJ booth",
      point: [0, 1.65, -12],
      description: "Behind the main stacks. A very different balance.",
    },
  ] satisfies Position[],
};
export function validateVenue(v: typeof venue) {
  if (![v.width, v.depth, v.height].every((n) => Number.isFinite(n) && n > 0))
    throw Error("Venue dimensions must be positive meters");
  const ids = new Set<string>();
  for (const s of v.speakers) {
    if (ids.has(s.id)) throw Error(`Duplicate speaker: ${s.id}`);
    ids.add(s.id);
    if (
      !s.position.every(Number.isFinite) ||
      !Number.isFinite(s.gain) ||
      !Number.isFinite(s.delay) ||
      !s.orientation.every(Number.isFinite) ||
      s.delay < 0
    )
      throw Error(`Invalid speaker ${s.id}`);
  }
  for (const p of v.positions)
    if (!p.point.every(Number.isFinite))
      throw Error(`Invalid position ${p.id}`);
  return v;
}
validateVenue(venue);
