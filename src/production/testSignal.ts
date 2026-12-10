/** Original deterministic test music. No external samples or copyrighted material. */
export function syntheticStructure(sampleRate = 22050, duration = 32) {
  const samples = new Float32Array(Math.round(sampleRate * duration));
  let seed = 7;
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate,
      p = t % 0.5,
      gap = t >= 12 && t < 20;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const rise = gap ? Math.max(0, (t - 16) / 4) : 0;
    const beat = gap
      ? 0
      : Math.sin(2 * Math.PI * 54 * t) * Math.exp(-p * 24) * 0.55 +
        Math.sin(2 * Math.PI * 76 * t) * 0.07;
    const top =
      (seed / 2147483648) *
      (gap ? 0.025 + rise * 0.06 : 0.025) *
      Math.exp(-(t % 0.25) * 25);
    samples[i] = beat + top + Math.sin(2 * Math.PI * 420 * t) * 0.018;
  }
  return samples;
}
