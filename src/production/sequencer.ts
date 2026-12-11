import { clamp, type MusicState } from "./music";
import { cueFamilies, type Pattern } from "./presets";
export type ShowSection = "standard" | "high-energy";
export interface CueState {
  section: ShowSection;
  pattern: Pattern;
  brightness: number;
  density: number;
  speed: number;
  fixtures: Float32Array;
  accent: number;
  cannonTime: number;
  cannonMode: number;
  cannonGroup: number;
  dropTime: number;
  cueId: number;
  bar: number;
  phrase: number;
}
/** Persistent discrete scheduler; renders consume its mutable output. No audio graph changes. */
export class CueSequencer {
  readonly state: CueState = {
    section: "standard",
    pattern: "wide fan",
    brightness: 0.1,
    density: 0.25,
    speed: 0.25,
    fixtures: new Float32Array(8),
    accent: 0,
    cannonTime: -100,
    cannonMode: 0,
    cannonGroup: 0,
    dropTime: -100,
    cueId: 0,
    bar: -1,
    phrase: -1,
  };
  private lastEval = -100;
  private changed = -100;
  private cueBeat = -1000;
  private nextBeats = 16;
  private seed = 1977;
  private lastDrop = 0;
  private lastFlash = -100;
  private lastCannon = -100;
  private preset = "";
  private eventAge = -100;
  private region: string | null = null;
  private pulseBeat = -1;
  private burstBeat = 0;
  suppressThrough(dropId: number) {
    this.lastDrop = Math.max(this.lastDrop, dropId);
  }
  reset() {
    this.region = null;
    this.lastDrop = 0;
    this.lastCannon = -100;
    this.lastFlash = -100;
    this.eventAge = -100;
    this.lastEval = -100;
    this.changed = -100;
    this.cueBeat = -1000;
    this.state.cannonTime = -100;
    this.state.dropTime = -100;
    this.state.accent = 0;
  }
  update(
    m: MusicState,
    time: number,
    beat: number,
    preset: string,
    anticipation: number,
    reduced: boolean,
    flashing: boolean,
    dt: number,
    highEnergy?: { id: string } | null,
  ) {
    const s = this.state,
      active = m.rms > 1e-6;
    const freshDrop =
      active &&
      m.dropId > this.lastDrop &&
      m.time - m.dropTime >= 0 &&
      m.time - m.dropTime < 0.5 &&
      m.confidence > 0.35;
    this.lastDrop = Math.max(this.lastDrop, m.dropId);
    const region =
      highEnergy === undefined
        ? (m.section === "drop" || m.section === "high-energy") && active
          ? `label-${m.dropId}`
          : null
        : (highEnergy?.id ?? null);
    const high = region !== null;
    const entry = active && high && region !== this.region;
    const changedEnergy = high !== (s.section === "high-energy");
    this.region = region;
    if (freshDrop && high) s.dropTime = m.dropTime;
    const halfBeat = Math.floor(beat / 4);
    const musicalAccent =
      halfBeat !== this.pulseBeat && Math.floor(beat / 8) % 4 === 0;
    this.pulseBeat = halfBeat;
    if (
      active &&
      flashing &&
      !reduced &&
      time - this.lastFlash >= 2.0 &&
      musicalAccent &&
      m.beatConfidence > 0.4
    ) {
      this.lastFlash = time;
      this.eventAge = time;
    }
    const additional =
      active &&
      high &&
      Math.floor(beat / 32) > this.burstBeat &&
      time - this.lastCannon > 16;
    if (entry || additional) {
      s.cannonTime = time;
      this.lastCannon = time;
      this.burstBeat = Math.floor(beat / 32);
      s.cannonMode = entry ? s.cueId % 3 : (s.cannonMode + 1) % 3;
      s.cannonGroup = (s.cannonGroup + 1) % 2;
    }
    const age = time - this.eventAge;
    s.accent =
      flashing && !reduced && age >= 0 && age < 0.65
        ? age < 0.05
          ? age / 0.05
          : age < 0.13
            ? 1
            : Math.exp(-(age - 0.13) * 15)
        : 0;
    if (entry || changedEnergy || time - this.lastEval >= 0.05) {
      this.lastEval = time;
      const candidate: ShowSection = high ? "high-energy" : "standard";
      const sectionChanged = candidate !== s.section;
      s.section = candidate;
      const boundary =
        m.beatConfidence > 0.4 ? Math.floor(beat / 4) !== s.bar : true;
      const family = cueFamilies[preset] || cueFamilies.Terrace;
      if (
        this.preset !== preset ||
        entry ||
        sectionChanged ||
        (beat - this.cueBeat >= this.nextBeats && boundary)
      ) {
        this.seed =
          (Math.imul(
            this.seed ^ Math.round(m.bandChange * 1000) ^ m.dropId,
            1664525,
          ) +
            1013904223) >>>
          0;
        const previous = family.indexOf(s.pattern);
        const index =
          (Math.max(0, previous) + 1 + (this.seed % (family.length - 1))) %
          family.length;
        s.pattern = family[index];
        s.cueId++;
        this.cueBeat = beat;
        this.nextBeats = [16, 32, 64, 128][this.seed % 4];
        this.preset = preset;
      }
      s.bar = m.beatConfidence > 0.4 ? Math.floor(beat / 4) : -1;
      s.phrase = s.bar >= 0 ? Math.floor(s.bar / 8) : -1;
    }
    const phase = Math.floor(beat / 4),
      mode = s.cueId % 8;
    const blackout = active && phase % 16 === 15 && beat % 4 > 3.6;
    const variation = 0.5 + 0.5 * Math.sin((beat * Math.PI) / 16 + s.cueId);
    const lightingHeavy = mode === 5;
    const bright =
      active && !blackout
        ? high
          ? lightingHeavy
            ? 0.48
            : 0.65 + 0.25 * variation
          : 0.075 + 0.055 * variation
        : 0.015;
    const groups = high ? 0.6 + 0.35 * variation : 0.2;
    const speed = high ? 0.65 + 0.3 * variation : 0.18 + 0.1 * variation;
    const smooth =
      1 -
      Math.exp(
        -dt /
          (entry || (high && time - this.lastCannon < 0.5)
            ? reduced
              ? 0.12
              : 0.07
            : high
              ? 0.35
              : 0.45),
      );
    s.brightness += (bright - s.brightness) * smooth;
    s.density +=
      ((high ? (lightingHeavy ? 0.4 : groups) : 0.18) - s.density) * smooth;
    s.speed += (speed - s.speed) * smooth;
    const step = Math.floor(beat / 2);
    for (let i = 0; i < 8; i++) {
      const selected = high
        ? entry ||
          time - this.lastCannon < 0.4 ||
          (mode === 0
            ? i % 2 === step % 2
            : mode === 1
              ? i % 4 === step % 4
              : mode === 2
                ? Math.abs(i - 3.5) < 3
                : mode === 3
                  ? i === step % 8
                  : mode === 4
                    ? i % 2 !== step % 2
                    : mode === 5
                      ? i % 4 === step % 4
                      : mode === 6
                        ? i < 4
                        : i >= 4)
        : mode % 3 === 0
          ? i === step % 8
          : mode % 3 === 1
            ? i % 4 === step % 4
            : i === (step + 3) % 8;
      const target = active && !blackout && selected ? (high ? 1 : 0.45) : 0;
      s.fixtures[i] += (target - s.fixtures[i]) * smooth;
      if (!high) s.fixtures[i] = Math.min(s.fixtures[i], 0.45);
    }
    if (!high) {
      s.brightness = Math.min(s.brightness, 0.14);
      s.density = Math.min(s.density, 0.22);
    }
    return s;
  }
}
