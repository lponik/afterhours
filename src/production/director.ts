import { CueSequencer } from "./sequencer";
import {
  clamp,
  silence,
  timelineAt,
  type MusicState,
  type Timeline,
} from "./music";
import {
  productionDefaults,
  cueFamilies,
  presets,
  productionColors,
  type ProductionSettings,
  type Pattern,
} from "./presets";
export interface ProductionState {
  music: MusicState;
  dropTime?: number;
  highEnergySection?: boolean;
  intensity: number;
  motion: number;
  pulse: number;
  impact: number;
  anticipation: number;
  pattern: Pattern;
  visual: number;
  colors: [string, string, string];
  sequence: number;
  scene: string;
}
const drops: Pattern[] = [
  "expanding burst",
  "crisscross",
  "tunnel",
  "symmetrical",
];
export class ProductionDirector {
  readonly sequencer = new CueSequencer();
  settings = { ...productionDefaults };
  timeline?: Timeline;
  source: "file" | "live" | "diagnostic" | "none" = "none";
  music = silence();
  state: ProductionState = {
    music: this.music,
    intensity: 0.12,
    motion: 0.2,
    pulse: 0,
    impact: 0,
    anticipation: 0,
    pattern: "layered sheets",
    visual: 0,
    colors: productionColors(productionDefaults),
    sequence: 0,
    scene: "Atmospheric introduction",
  };
  private lastMedia = -1;
  private suppressDropId = 0;
  private cachedTimeline?: Timeline;
  private dropTimes: number[] = [];
  danceBeat = 0;
  private cueAt = -100;
  private cueIndex = 0;
  elapsed = 0;
  frameMs = 0;
  p95FrameMs = 0;
  frameSamples = new Float32Array(240);
  frameCursor = 0;
  drawCalls = 0;
  triangles = 0;
  private clock = 0;
  reset(source: typeof this.source = "none") {
    this.sequencer.reset();
    this.source = source;
    this.timeline = undefined;
    this.music = silence();
    this.lastMedia = -1;

    this.suppressDropId = 0;
    // Keep visual animation clocks continuous across source changes.
    this.clock = 0;
  }
  sample(time: number, playing: boolean) {
    if (this.source !== "file" || !this.timeline) return;
    if (Math.abs(time - this.lastMedia) > 0.5 || time < this.lastMedia) {
      this.suppressDropId = timelineAt(this.timeline, time).dropId;
      this.sequencer.suppressThrough(this.suppressDropId);
    }
    this.state.highEnergySection =
      this.timeline.dropRegions?.some((r) => time >= r.start && time < r.end) ??
      false;
    this.lastMedia = time;
    const frame = timelineAt(this.timeline, time);
    this.music = playing
      ? {
          ...frame,
          time,
          beatPhase: frame.bpm
            ? (((frame.beatPhase + ((time - frame.time) * frame.bpm) / 60) %
                1) +
                1) %
              1
            : 0,
        }
      : { ...frame, rms: 0, energy: 0, onset: false };
  }
  update(dt: number) {
    const s = this.settings,
      m = this.music;
    this.danceBeat += (Math.min(dt, 0.1) * (this.music.bpm || 96)) / 60;
    this.elapsed += dt;
    this.clock += dt;
    const active = m.rms > 1e-6;
    const age = m.time - m.dropTime;
    const impact =
      active &&
      age >= 0 &&
      age < 2.4 &&
      (this.source !== "file" || m.dropId > this.suppressDropId)
        ? Math.exp(-age * 1.1) * s.dropIntensity
        : 0;
    let anticipation = m.section === "build-up" ? m.tension : 0;
    if (this.source === "file" && this.timeline && active) {
      if (this.cachedTimeline !== this.timeline) {
        this.cachedTimeline = this.timeline;
        this.dropTimes = this.timeline.frames
          .filter((f, i, a) => i > 0 && f.dropId > a[i - 1].dropId)
          .map((f) => f.time);
      }
      const upcoming = this.dropTimes.find((t) => t > m.time && t - m.time < 4);
      if (upcoming !== undefined)
        anticipation = Math.max(anticipation, 1 - (upcoming - m.time) / 4);
    }
    const restrained =
      m.section === "breakdown" ||
      m.section === "outro" ||
      m.section === "intro";
    const target = active
      ? clamp(
          (restrained ? 0.17 : 0.33) +
            m.energy * s.sensitivity * (restrained ? 0.23 : 0.48) +
            impact * 0.35 +
            anticipation * 0.1,
        )
      : 0.16;
    const response = s.reducedFlash ? 0.8 : 0.18;
    this.state.intensity +=
      (target - this.state.intensity) * (1 - Math.exp(-dt / response));
    this.state.impact +=
      (impact - this.state.impact) *
      (1 - Math.exp(-dt / (s.reducedFlash ? 0.55 : 0.09)));
    this.state.anticipation = anticipation;
    this.state.music = m;
    const sequence = m.dropId % 4;
    this.state.sequence = sequence;
    this.state.colors = productionColors(s);
    this.state.motion =
      (0.12 + s.speed * (restrained ? 0.35 : 1) + anticipation * 0.6) *
      presets[s.preset].movement;
    this.state.pulse =
      active && m.bpm && m.beatConfidence > 0.2
        ? Math.exp(-m.beatPhase * (s.reducedFlash ? 3 : 7)) * m.beatConfidence
        : 0;
    this.state.pattern = s.autoPatterns
      ? impact > 0.08
        ? drops[sequence]
        : m.section === "build-up"
          ? "narrow fan"
          : restrained
            ? "liquid sky"
            : s.pattern
      : s.pattern;
    const family = cueFamilies[s.preset] || cueFamilies.Terrace;
    if (
      s.autoPatterns &&
      this.elapsed - this.cueAt >
        (m.beatConfidence > 0.4 && m.bpm ? (32 * 60) / m.bpm : 20)
    ) {
      this.cueAt = this.elapsed;
      this.cueIndex = (this.cueIndex + 1 + (m.dropId % 3)) % family.length;
    }
    if (
      s.autoPatterns &&
      !restrained &&
      m.section !== "build-up" &&
      impact <= 0.08
    )
      this.state.pattern = family[this.cueIndex];
    const cue = this.sequencer.update(
      m,
      this.elapsed,
      this.danceBeat,
      s.preset,
      anticipation,
      s.reducedFlash,
      s.strobe,
      dt,
      this.source === "file" && this.timeline?.dropRegions
        ? (this.timeline.dropRegions.find(
            (r) => m.time >= r.start && m.time < r.end,
          ) ?? null)
        : undefined,
    );
    this.state.dropTime = cue.dropTime;
    this.state.intensity = cue.brightness;
    this.state.motion *= cue.speed;
    this.state.pulse = cue.accent;
    if (s.autoPatterns) this.state.pattern = cue.pattern;
    this.state.visual = s.autoVisuals
      ? cue.section === "high-energy" && impact > 0.1
        ? (presets[s.preset].visual + sequence + 1) % 6
        : presets[s.preset].visual
      : s.visual;
    this.state.scene =
      impact > 0.1
        ? "Drop impact"
        : anticipation > 0.5
          ? "Pre-drop anticipation"
          : m.section === "high-energy"
            ? "High-energy groove"
            : m.section === "groove"
              ? "Minimal house groove"
              : m.section === "breakdown"
                ? "Atmospheric breakdown"
                : m.section === "build-up"
                  ? "Focused build-up"
                  : m.section === "outro"
                    ? "Ambient outro"
                    : m.section === "transition"
                      ? "Transition"
                      : "Atmospheric introduction";

    return this.state;
  }
}
export const director = new ProductionDirector();
