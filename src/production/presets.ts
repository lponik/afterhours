export const patterns = [
  "wide fan",
  "narrow fan",
  "horizontal scan",
  "vertical scan",
  "tunnel",
  "cone",
  "crisscross",
  "grid",
  "liquid sky",
  "ceiling sweep",
  "layered sheets",
  "rotating fan",
  "alternating bursts",
  "symmetrical",
  "expanding burst",
  "converging",
  "wave scan",
] as const;
export type Pattern = (typeof patterns)[number];
export const legacyPresetNames = [
  "Underground Green",
  "Warehouse Techno",
  "Miami Terrace",
  "Festival Production",
  "Minimal Deep House",
  "Cyber",
  "Monochrome",
  "Custom",
] as const;
export const presetNames = [
  "Underground",
  "Liquid Sky",
  "Geometry",
  "Terrace",
  "Peak Time",
] as const;
export type PresetName =
  (typeof presetNames)[number] | (typeof legacyPresetNames)[number];
export interface ProductionSettings {
  preset: PresetName;
  lasers: boolean;
  intensity: number;
  density: number;
  thickness: number;
  beamCount: number;
  speed: number;
  sensitivity: number;
  dropIntensity: number;
  palette: string;
  customColor: string;
  pattern: Pattern;
  autoPatterns: boolean;
  transition: number;
  haze: number;
  bloom: number;
  lighting: number;
  strobe: boolean;
  reducedFlash: boolean;
  screens: boolean;
  screenBrightness: number;
  visual: number;
  complexity: number;
  screenSensitivity: number;
  screenDrop: number;
  autoVisuals: boolean;
  crowdResponse: number;
  effects: boolean;
  fixtureGroups: "all" | "stage" | "overhead";
}
export const productionDefaults: ProductionSettings = {
  preset: "Terrace",
  lasers: true,
  intensity: 0.75,
  density: 0.8,
  thickness: 1,
  beamCount: 20,
  speed: 0.55,
  sensitivity: 1,
  dropIntensity: 0.8,
  palette: "preset",
  customColor: "#b6ff75",
  pattern: "layered sheets",
  autoPatterns: true,
  transition: 0.55,
  haze: 0.4,
  bloom: 0.35,
  lighting: 0.65,
  strobe: false,
  reducedFlash: true,
  screens: true,
  screenBrightness: 0.6,
  visual: 0,
  complexity: 0.6,
  screenSensitivity: 1,
  screenDrop: 0.7,
  autoVisuals: true,
  crowdResponse: 0.75,
  effects: true,
  fixtureGroups: "all",
};
export const presets: Record<
  PresetName,
  {
    colors: [string, string, string];
    pattern: Pattern;
    speed: number;
    density: number;
    intensity: number;
    visual: number;
    ambient: string;
    movement: number;
  }
> = {
  "Peak Time": {
    colors: ["#ffa653", "#9a7aff", "#76ffff"],
    pattern: "tunnel",
    speed: 0.8,
    density: 1,
    intensity: 0.95,
    visual: 2,
    ambient: "#535880",
    movement: 1.3,
  },
  Terrace: {
    colors: ["#7dff9b", "#ae67ff", "#4bddec"],
    pattern: "layered sheets",
    speed: 0.55,
    density: 0.8,
    intensity: 0.75,
    visual: 0,
    ambient: "#927253",
    movement: 1,
  },
  Geometry: {
    colors: ["#35eaff", "#f34ade", "#5875ff"],
    pattern: "grid",
    speed: 0.9,
    density: 0.9,
    intensity: 0.8,
    visual: 4,
    ambient: "#484f89",
    movement: 1.2,
  },
  "Liquid Sky": {
    colors: ["#8dc7a8", "#d1bd94", "#87abae"],
    pattern: "liquid sky",
    speed: 0.2,
    density: 0.3,
    intensity: 0.4,
    visual: 1,
    ambient: "#735f45",
    movement: 0.45,
  },
  Underground: {
    colors: ["#91ff49", "#27b976", "#d0ff92"],
    pattern: "wide fan",
    speed: 0.45,
    density: 0.7,
    intensity: 0.7,
    visual: 3,
    ambient: "#41604a",
    movement: 0.8,
  },
  "Underground Green": {
    colors: ["#91ff49", "#27b976", "#d0ff92"],
    pattern: "wide fan",
    speed: 0.45,
    density: 0.7,
    intensity: 0.7,
    visual: 3,
    ambient: "#41604a",
    movement: 0.8,
  },
  "Warehouse Techno": {
    colors: ["#e3e9f4", "#ff2939", "#7aff76"],
    pattern: "crisscross",
    speed: 0.85,
    density: 0.6,
    intensity: 0.85,
    visual: 4,
    ambient: "#423548",
    movement: 1.4,
  },
  "Miami Terrace": {
    colors: ["#7dff9b", "#ae67ff", "#4bddec"],
    pattern: "layered sheets",
    speed: 0.55,
    density: 0.8,
    intensity: 0.75,
    visual: 0,
    ambient: "#927253",
    movement: 1,
  },
  "Festival Production": {
    colors: ["#ffa653", "#9a7aff", "#76ffff"],
    pattern: "tunnel",
    speed: 0.8,
    density: 1,
    intensity: 0.95,
    visual: 2,
    ambient: "#535880",
    movement: 1.3,
  },
  "Minimal Deep House": {
    colors: ["#8dc7a8", "#d1bd94", "#87abae"],
    pattern: "liquid sky",
    speed: 0.2,
    density: 0.3,
    intensity: 0.4,
    visual: 1,
    ambient: "#735f45",
    movement: 0.45,
  },
  Cyber: {
    colors: ["#35eaff", "#f34ade", "#5875ff"],
    pattern: "grid",
    speed: 0.9,
    density: 0.9,
    intensity: 0.8,
    visual: 4,
    ambient: "#484f89",
    movement: 1.2,
  },
  Monochrome: {
    colors: ["#b6ff75", "#b6ff75", "#b6ff75"],
    pattern: "symmetrical",
    speed: 0.45,
    density: 0.65,
    intensity: 0.7,
    visual: 2,
    ambient: "#46564c",
    movement: 0.7,
  },
  Custom: {
    colors: ["#b6ff75", "#af75ff", "#45ddff"],
    pattern: "wave scan",
    speed: 0.55,
    density: 0.8,
    intensity: 0.75,
    visual: 0,
    ambient: "#695f7e",
    movement: 1,
  },
};
Object.assign(presets, {
  Underground: { ...presets["Underground Green"] },
  "Liquid Sky": { ...presets["Minimal Deep House"], pattern: "liquid sky" },
  Geometry: { ...presets.Cyber, pattern: "symmetrical" },
  Terrace: { ...presets["Miami Terrace"] },
  "Peak Time": { ...presets["Festival Production"] },
});
export const cueFamilies: Record<string, readonly Pattern[]> = {
  Underground: [
    "wide fan",
    "narrow fan",
    "ceiling sweep",
    "symmetrical",
    "converging",
    "vertical scan",
    "rotating fan",
    "wave scan",
  ],
  "Liquid Sky": [
    "liquid sky",
    "layered sheets",
    "horizontal scan",
    "wave scan",
    "ceiling sweep",
    "wide fan",
    "converging",
    "symmetrical",
  ],
  Geometry: [
    "grid",
    "tunnel",
    "cone",
    "crisscross",
    "symmetrical",
    "rotating fan",
    "converging",
    "expanding burst",
  ],
  Terrace: [
    "wide fan",
    "wave scan",
    "layered sheets",
    "ceiling sweep",
    "liquid sky",
    "cone",
    "horizontal scan",
    "symmetrical",
  ],
  "Peak Time": [
    "tunnel",
    "crisscross",
    "expanding burst",
    "cone",
    "grid",
    "rotating fan",
    "symmetrical",
    "vertical scan",
  ],
};

export function applyPreset(
  name: PresetName,
  current: ProductionSettings,
): ProductionSettings {
  const p = presets[name];
  return {
    ...current,
    preset: name,
    pattern: p.pattern,
    speed: p.speed,
    density: p.density,
    intensity: p.intensity,
    visual: p.visual,
  };
}
export function productionColors(
  s: ProductionSettings,
): [string, string, string] {
  if (s.palette === "custom" || s.preset === "Monochrome")
    return [s.customColor, s.customColor, s.customColor];
  if (s.palette === "ice") return ["#d1edff", "#6994ff", "#70f6f5"];
  if (s.palette === "ember") return ["#ff6549", "#d62653", "#ffce85"];
  return presets[s.preset].colors;
}
