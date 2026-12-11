import type { ProductionState } from "./director";
export interface DancePose {
  bob: number;
  lean: number;
  step: number;
  arms: number;
  nod: number;
  state: string;
}
export function dancePose(
  index: number,
  d: ProductionState,
  elapsed: number,
  response: number,
  out: DancePose,
  continuousBeat?: number,
): DancePose {
  const seed = (Math.sin((index + 1) * 91.17) + 1) * 0.5,
    style = index % 5,
    delay = seed * 0.65;
  const age = d.music.time - (d.dropTime ?? d.music.dropTime);
  const reacting = age > delay && age < delay + 1.5 && d.impact > 0.03;
  const active = d.music.rms > 1e-6;
  const beat =
    continuousBeat ??
    (d.music.bpm ? d.music.beat + d.music.beatPhase : elapsed * 0.24);
  const phase = beat * Math.PI * 2 + seed * 0.55;
  const restrained = ["intro", "breakdown", "outro"].includes(d.music.section);
  const intensity = active
    ? (restrained ? 0.2 : 0.4 + d.music.energy * 0.6) * response
    : 0.07;
  out.bob = Math.max(0, Math.sin(phase)) * 0.055 * intensity;
  out.lean = Math.sin(phase * 0.5 + seed) * 0.12 * intensity;
  out.step = Math.sin(phase * 0.5 + style) * 0.08 * intensity;
  out.arms = 0.12 + Math.sin(phase * 0.5 + seed) * 0.12 * intensity;
  out.nod = Math.sin(phase) * 0.12 * intensity;
  out.state = active
    ? restrained
      ? "sway"
      : style === 0
        ? "step"
        : style === 1
          ? "nod"
          : "dance"
    : "idle";
  if (reacting) {
    if (style === 0 || style === 3) {
      out.bob +=
        Math.max(0, Math.sin(((age - delay) * Math.PI) / 1.5)) * 0.3 * response;
      out.state = "jump";
    } else if (style === 1 || style === 2) {
      out.arms = 2.3 * response;
      out.state = "arms raised";
    } else {
      out.lean *= 2;
      out.state = "drop reaction";
    }
  } else if (d.music.section === "build-up") {
    out.arms += seed > 0.6 ? d.anticipation * 1.5 : 0;
    out.state = "anticipation";
  } else if (d.music.section === "high-energy") {
    out.bob *= 1.6;
    if (seed > 0.8) out.arms += 0.6;
    out.state = "energetic dance";
  }
  return out;
}
