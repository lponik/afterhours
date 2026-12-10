export interface EqFilter {
  type: "peaking" | "lowshelf" | "highshelf";
  frequency: number;
  gain: number;
  q: number;
}
export interface HeadphoneProfile {
  name: string;
  preamp: number;
  filters: EqFilter[];
  source: string;
  target: string;
}
export function validateProfile(
  value: unknown,
  sampleRate: number,
): HeadphoneProfile {
  if (!value || typeof value !== "object")
    throw Error("Profile must be an object");
  const p = value as Record<string, unknown>;
  if (
    typeof p.name !== "string" ||
    p.name.length > 160 ||
    !Array.isArray(p.filters) ||
    p.filters.length > 20 ||
    p.filters.length === 0
  )
    throw Error("Profile needs a name and 1–20 filters");
  if (
    typeof p.preamp !== "number" ||
    !Number.isFinite(p.preamp) ||
    p.preamp > 0 ||
    p.preamp < -30
  )
    throw Error("Preamp must be −30 to 0 dB");
  const filters: EqFilter[] = p.filters.map((raw: unknown) => {
    if (!raw || typeof raw !== "object") throw Error("Malformed EQ filter");
    const f = raw as Record<string, unknown>;
    if (
      !["peaking", "lowshelf", "highshelf"].includes(String(f.type)) ||
      typeof f.frequency !== "number" ||
      !Number.isFinite(f.frequency) ||
      f.frequency < 20 ||
      f.frequency > Math.min(20000, sampleRate * 0.45) ||
      typeof f.gain !== "number" ||
      !Number.isFinite(f.gain) ||
      f.gain < -18 ||
      f.gain > 6 ||
      typeof f.q !== "number" ||
      !Number.isFinite(f.q) ||
      f.q < 0.15 ||
      f.q > 10
    )
      throw Error("EQ limits: 20 Hz–0.45 × sample rate, −18…+6 dB, Q 0.15…10");
    if (f.type !== "peaking" && Math.abs(f.q - Math.SQRT1_2) > 0.02)
      throw Error("Shelf Q must be 0.707 (Web Audio fixed-slope shelf)");
    return {
      type: f.type as EqFilter["type"],
      frequency: f.frequency,
      gain: f.gain,
      q: f.q,
    };
  });
  const maximumBoost = filters.reduce((sum, f) => sum + Math.max(0, f.gain), 0);
  if (maximumBoost > 24)
    throw Error("Combined corrective boost exceeds 24 dB budget");
  const preamp = Math.min(p.preamp, -maximumBoost);
  return {
    name: p.name,
    filters,
    preamp,
    source:
      typeof p.source === "string"
        ? p.source
        : "User import · provenance unverified",
    target:
      typeof p.target === "string"
        ? p.target
        : "User supplied target; compatibility must be checked",
  };
}
export function importProfile(
  text: string,
  sampleRate: number,
  name = "Imported headphone EQ",
): HeadphoneProfile {
  if (text.length > 100000) throw Error("Profile is too large");
  if (text.trim().startsWith("{"))
    return validateProfile(JSON.parse(text), sampleRate);
  const filters: EqFilter[] = [];
  let preamp = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const p = line.match(/^Preamp:\s*([-+\d.]+)\s*dB\s*$/i);
    if (p) {
      preamp = Number(p[1]);
      continue;
    }
    if (/^Filter\s+\d+:\s*OFF/i.test(line)) continue;
    const f = line.match(
      /^Filter\s+\d+:\s*ON\s+(PK|LS|HS|LSC|HSC)\s+Fc\s+([-+\d.]+)\s+Hz\s+Gain\s+([-+\d.]+)\s+dB\s+Q\s+([-+\d.]+)\s*$/i,
    );
    if (!f) throw Error(`Unsupported AutoEq line: ${line.slice(0, 100)}`);
    filters.push({
      type:
        f[1].toUpperCase() === "PK"
          ? "peaking"
          : f[1].toUpperCase().startsWith("LS")
            ? "lowshelf"
            : "highshelf",
      frequency: Number(f[2]),
      gain: Number(f[3]),
      q: Number(f[4]),
    });
  }
  return validateProfile(
    {
      name,
      preamp,
      filters,
      source: "User-imported AutoEq text",
      target: "User profile target; do not stack other headphone correction",
    },
    sampleRate,
  );
}
interface EqGraph {
  entry: GainNode;
  gain: GainNode;
  nodes: AudioNode[];
}
export class HeadphoneCorrection {
  private current?: EqGraph;
  private retire = new Set<EqGraph>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  profile?: HeadphoneProfile;
  enabled = false;
  constructor(
    private context: BaseAudioContext,
    private input: AudioNode,
    private output: AudioNode,
  ) {
    this.apply(false);
  }
  apply(enabled: boolean, profile = this.profile) {
    if (profile) profile = validateProfile(profile, this.context.sampleRate);
    this.profile = profile;
    this.enabled = enabled && !!profile;
    const c = this.context,
      entry = c.createGain(),
      gain = c.createGain(),
      nodes: AudioNode[] = [entry, gain];
    this.input.connect(entry);
    let tail: AudioNode = entry;
    if (this.enabled && profile) {
      entry.gain.value = 10 ** (profile.preamp / 20);
      for (const f of profile.filters) {
        const filter = c.createBiquadFilter();
        filter.type = f.type;
        filter.frequency.value = f.frequency;
        filter.gain.value = f.gain;
        filter.Q.value = f.q;
        tail.connect(filter);
        tail = filter;
        nodes.push(filter);
      }
    }
    tail.connect(gain).connect(this.output);
    const now = c.currentTime;
    gain.gain.setValueAtTime(this.current ? 0 : 1, now);
    gain.gain.linearRampToValueAtTime(1, now + 0.15);
    const next = { entry, gain, nodes };
    if (this.current) {
      const old = this.current;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + 0.15);
      this.retire.add(old);
      const timer = setTimeout(() => {
        this.input.disconnect(old.entry);
        old.nodes.forEach((n) => n.disconnect());
        this.retire.delete(old);
        this.timers.delete(timer);
      }, 300);
      this.timers.add(timer);
    }
    this.current = next;
  }
  dispose() {
    this.timers.forEach(clearTimeout);
    for (const graph of [
      ...this.retire,
      ...(this.current ? [this.current] : []),
    ]) {
      try {
        this.input.disconnect(graph.entry);
      } catch {}
      graph.nodes.forEach((n) => n.disconnect());
    }
    this.retire.clear();
    this.timers.clear();
    this.current = undefined;
  }
}
