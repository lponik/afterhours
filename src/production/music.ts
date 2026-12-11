/** Platform-independent causal DSP and heuristic musical structure tracking. */
export type Section =
  | "intro"
  | "groove"
  | "breakdown"
  | "build-up"
  | "drop"
  | "high-energy"
  | "transition"
  | "outro";
export interface Features {
  time: number;
  rms: number;
  peak: number;
  sub: number;
  bass: number;
  mid: number;
  high: number;
  flux: number;
  density: number;
}
export interface MusicState extends Features {
  energy: number;
  shortEnergy: number;
  longEnergy: number;
  bandChange: number;
  onset: boolean;
  transient: number;
  beatProbability: number;
  bpm: number | null;
  beatConfidence: number;
  beatPhase: number;
  beat: number;
  section: Section;
  confidence: number;
  dropId: number;
  dropTime: number;
  tension: number;
}
export const silence = (time = 0): MusicState => ({
  time,
  rms: 0,
  peak: 0,
  sub: 0,
  bass: 0,
  mid: 0,
  high: 0,
  flux: 0,
  density: 0,
  energy: 0,
  shortEnergy: 0,
  longEnergy: 0,
  bandChange: 0,
  onset: false,
  transient: 0,
  beatProbability: 0,
  bpm: null,
  beatConfidence: 0,
  beatPhase: 0,
  beat: 0,
  section: "intro",
  confidence: 0,
  dropId: 0,
  dropTime: -100,
  tension: 0,
});
export const clamp = (x: number, a = 0, b = 1) =>
  Math.min(b, Math.max(a, Number.isFinite(x) ? x : 0));
export class SpectralExtractor {
  readonly size = 2048;
  readonly real = new Float64Array(this.size);
  readonly imag = new Float64Array(this.size);
  readonly previous = new Float64Array(this.size / 2);
  readonly window = Float64Array.from(
    { length: this.size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.size - 1)),
  );
  analyze(samples: Float32Array, fs: number, time: number): Features {
    const n = this.size,
      re = this.real,
      im = this.imag;
    let power = 0,
      peak = 0;
    for (let i = 0; i < n; i++) {
      const v = Number.isFinite(samples[i]) ? samples[i] : 0;
      power += v * v;
      peak = Math.max(peak, Math.abs(v));
      re[i] = v * this.window[i];
      im[i] = 0;
    }
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const temp = re[i];
        re[i] = re[j];
        re[j] = temp;
      }
    }
    for (let length = 2; length <= n; length <<= 1) {
      const angle = (-2 * Math.PI) / length,
        wr = Math.cos(angle),
        wi = Math.sin(angle);
      for (let start = 0; start < n; start += length) {
        let cr = 1,
          ci = 0;
        for (let k = 0; k < length / 2; k++) {
          const a = start + k,
            b = a + length / 2,
            tr = cr * re[b] - ci * im[b],
            ti = cr * im[b] + ci * re[b];
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
          const next = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = next;
        }
      }
    }
    let sub = 0,
      bass = 0,
      mid = 0,
      high = 0,
      flux = 0,
      density = 0,
      max = 0;
    for (let i = 1; i < n / 2; i++)
      max = Math.max(max, Math.hypot(re[i], im[i]));
    for (let i = 1; i < n / 2; i++) {
      const magnitude = (Math.hypot(re[i], im[i]) * 4) / n,
        f = (i * fs) / n;
      if (f < 25) continue;
      if (f < 65) sub += magnitude * magnitude;
      else if (f < 180) bass += magnitude * magnitude;
      else if (f < 2500) mid += magnitude * magnitude;
      else high += magnitude * magnitude;
      flux += Math.max(0, magnitude - this.previous[i]);
      this.previous[i] = magnitude;
      if (Math.hypot(re[i], im[i]) > max * 0.05) density++;
    }
    return {
      time,
      rms: Math.sqrt(power / n),
      peak,
      sub: Math.sqrt(sub),
      bass: Math.sqrt(bass),
      mid: Math.sqrt(mid),
      high: Math.sqrt(high),
      flux,
      density: density / (n / 2),
    };
  }
  reset() {
    this.previous.fill(0);
  }
}
export class MusicalTracker {
  state = silence();
  private started = -1;
  private last = -1;
  private fluxMean = 0;
  private fluxVar = 0;
  private energyRef = 0;
  private lowRef = 0;
  private short = 0;
  private long = 0;
  private lowShort = 0;
  private suppressed = 0;
  private gapUntil = -1;
  private gapLength = 0;
  private candidate = -1;
  private lastOnset = -10;
  private onsets: number[] = [];
  private votes = new Float64Array(111);
  private anchor = 0;
  private stateAt = 0;
  private active = 0;
  private silenceFor = 0;
  private previousLow = 0;
  reset(time = 0) {
    this.state = silence(time);
    this.started = -1;
    this.last = -1;
    this.fluxMean = 0;
    this.fluxVar = 0;
    this.energyRef = 0;
    this.lowRef = 0;
    this.short = 0;
    this.long = 0;
    this.lowShort = 0;
    this.suppressed = 0;
    this.gapUntil = -1;
    this.gapLength = 0;
    this.candidate = -1;
    this.lastOnset = -10;
    this.onsets = [];
    this.votes.fill(0);
    this.anchor = time;
    this.stateAt = time;
    this.active = 0;
    this.silenceFor = 0;
    this.previousLow = 0;
  }
  update(f: Features): MusicState {
    if (this.last >= 0 && (f.time < this.last || f.time - this.last > 1))
      this.reset(f.time);
    if (this.started < 0) this.started = f.time;
    const dt = this.last < 0 ? 0.025 : clamp(f.time - this.last, 0.001, 0.2);
    this.last = f.time;
    const low = f.sub + f.bass;
    const smooth = (a: number, b: number, seconds: number) =>
      a + (b - a) * (1 - Math.exp(-dt / seconds));
    this.short = smooth(this.short, f.rms, 0.18);
    this.long = smooth(this.long, f.rms, 8);
    this.lowShort = smooth(this.lowShort, low, 0.15);
    this.energyRef = Math.max(f.rms, this.energyRef * Math.exp(-dt / 18));
    this.lowRef = Math.max(low, this.lowRef * Math.exp(-dt / 24));
    const energy = clamp((this.short / Math.max(1e-7, this.energyRef)) * 0.85);
    const lowRatio = this.lowShort / Math.max(1e-7, this.lowRef);
    const threshold = this.fluxMean + Math.sqrt(this.fluxVar) * 1.35;
    const onset =
      f.flux > Math.max(1e-7, threshold) &&
      f.time - this.lastOnset > 0.16 &&
      f.rms > Math.max(1e-6, this.energyRef * 0.04);
    const delta = f.flux - this.fluxMean;
    this.fluxMean = smooth(this.fluxMean, f.flux, 1.4);
    this.fluxVar = smooth(this.fluxVar, delta * delta, 1.4);
    let bpm = this.state.bpm,
      confidence = this.state.beatConfidence * Math.exp(-dt / 6);
    if (onset && !["breakdown", "build-up"].includes(this.state.section)) {
      for (let i = 0; i < this.votes.length; i++) this.votes[i] *= 0.94;
      for (const t of this.onsets) {
        const interval = f.time - t;
        if (interval > 4) continue;
        for (let beats = 1; beats <= 8; beats++) {
          const tempo = (60 * beats) / interval;
          if (tempo >= 70 && tempo <= 180) {
            const bin = Math.round(tempo) - 70;
            this.votes[bin] += 1 / beats;
          }
        }
      }
      this.onsets.push(f.time);
      this.onsets = this.onsets.filter((t) => f.time - t < 8);

      let best = 0,
        score = 0,
        total = 0;
      for (let i = 0; i < this.votes.length; i++) {
        const s =
          (this.votes[i - 1] || 0) +
          2 * this.votes[i] +
          (this.votes[i + 1] || 0);
        total += this.votes[i];
        if (s > score) {
          best = i;
          score = s;
        }
      }
      confidence =
        clamp((score / Math.max(0.01, total)) * 2) *
        clamp(this.onsets.length / 8);
      if (this.onsets.length >= 5 && confidence > 0.22) {
        const estimate = best + 70;
        bpm =
          bpm && Math.abs(bpm - estimate) < 8
            ? bpm * 0.85 + estimate * 0.15
            : estimate;
        const period = 60 / bpm,
          phase = (f.time - this.anchor) / period,
          nearest = Math.round(phase);
        if (this.state.bpm === null) this.anchor = f.time;
        else if (Math.abs(phase - nearest) < 0.22)
          this.anchor += clamp((phase - nearest) * period, -0.03, 0.03);
      }
    }
    if (onset) this.lastOnset = f.time;
    if (confidence < 0.12) bpm = null;
    const phase = bpm
        ? (((((f.time - this.anchor) * bpm) / 60) % 1) + 1) % 1
        : 0,
      beat = bpm ? Math.floor(((f.time - this.anchor) * bpm) / 60) : 0;
    if (f.rms < Math.max(1e-6, this.energyRef * 0.025)) this.silenceFor += dt;
    else this.silenceFor = 0;
    if (lowRatio > 0.25 && energy > 0.28) this.active += dt;
    const wasSuppressed = this.suppressed;
    if (lowRatio < 0.16 && this.active > 3) this.suppressed += dt;
    else {
      if (this.suppressed > 1.8) {
        this.gapLength = this.suppressed;
        this.gapUntil = f.time + 1.2;
      }
      this.suppressed = 0;
    }
    const bandChange = low - this.previousLow;
    this.previousLow = low;
    const restoration = lowRatio > 0.28 && f.time < this.gapUntil;
    const strongOnset = onset || f.time - this.lastOnset < 0.22;
    if (
      restoration &&
      strongOnset &&
      this.short > this.long * 0.9 &&
      f.time - this.state.dropTime > 12 &&
      this.active > 4 &&
      this.candidate < 0
    )
      this.candidate = f.time;
    let section = this.state.section,
      dropId = this.state.dropId,
      dropTime = this.state.dropTime,
      sectionConfidence = 0.5;
    const tension = clamp(
      (f.high / Math.max(1e-7, this.lowRef)) * 0.4 +
        (this.suppressed / 10) * 0.5 +
        this.state.transient * 0.15,
    );
    if (this.candidate >= 0) {
      if (lowRatio < 0.2) this.candidate = -1;
      else if (f.time - this.candidate > 0.28) {
        dropId++;
        dropTime = f.time;
        section = "drop";
        sectionConfidence = clamp(
          0.65 + this.gapLength * 0.02 + f.density * 0.2,
        );
        this.stateAt = f.time;
        this.candidate = -1;
        this.gapUntil = -1;
      }
    }
    if (section === "drop" && f.time - dropTime > 1.4) {
      section = "high-energy";
      this.stateAt = f.time;
    } else if (section !== "drop" && f.time - this.stateAt > 2.5) {
      let next: Section = section;
      if (this.silenceFor > 4 && f.time - this.started > 10) next = "outro";
      else if (this.suppressed > 2)
        next = tension > 0.55 ? "build-up" : "breakdown";
      else if (wasSuppressed > 1.8 && !restoration) next = "transition";
      else if (f.time - this.started < 6) next = "intro";
      else if (energy > 0.65 && lowRatio > 0.45) next = "high-energy";
      else if (energy > 0.18) next = "groove";
      else next = "transition";
      if (next !== section) {
        section = next;
        this.stateAt = f.time;
      }
    }
    this.state = {
      ...f,
      energy,
      shortEnergy: this.short,
      longEnergy: this.long,
      bandChange,
      onset,
      transient: clamp((f.flux / Math.max(1e-7, this.fluxMean)) * 0.25),
      beatProbability: onset ? confidence : confidence * Math.exp(-phase * 7),
      bpm,
      beatConfidence: confidence,
      beatPhase: phase,
      beat,
      section,
      confidence: sectionConfidence,
      dropId,
      dropTime,
      tension,
    };
    return this.state;
  }
}
export interface Timeline {
  dropRegions?: import("./drop-regions").DropRegion[];
  structure?: import("./structure").StructureEvents;
  frames: MusicState[];
  duration: number;
  wave: number[];
  sampleRate: number;
}
export function timelineAt(timeline: Timeline, time: number) {
  let lo = 0,
    hi = timeline.frames.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (timeline.frames[mid].time <= time) lo = mid;
    else hi = mid - 1;
  }
  return timeline.frames[lo] || silence(time);
}
