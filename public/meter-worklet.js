class SafetyMeter extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.enableLimit = options.processorOptions?.limit !== false;
    this.gain = 1;
    this.n = 0;
    this.peak = [0, 0];
    this.sums = [0, 0];
    this.cross = 0;
    this.limited = false;
    this.count = 0;
  }
  process(inputs, outputs) {
    const input = inputs[0],
      out = outputs[0];
    if (!input?.length) return true;
    for (let i = 0; i < out[0].length; i++) {
      let max = 0;
      for (let c = 0; c < out.length; c++)
        max = Math.max(max, Math.abs(input[c % input.length][i] || 0));
      const target = this.enableLimit && max > 0.88 ? 0.88 / max : 1;
      this.gain =
        target < this.gain
          ? target
          : Math.min(target, this.gain + 1 / (sampleRate * 0.4));
      this.limited ||= this.gain < 0.99;
      for (let c = 0; c < out.length; c++) {
        const raw = (input[c % input.length][i] || 0) * this.gain;
        const v = Number.isFinite(raw) ? raw : 0;
        out[c][i] = v;
        this.peak[c] = Math.max(this.peak[c] || 0, Math.abs(v));
        this.sums[c] = (this.sums[c] || 0) + v * v;
      }
      this.cross += (out[0][i] || 0) * (out[1]?.[i] || 0);
      this.count++;
    }
    this.n += out[0].length;
    if (this.n >= sampleRate / 12) {
      const corr =
        this.cross / Math.max(1e-12, Math.sqrt(this.sums[0] * this.sums[1]));
      this.port.postMessage({
        peak: this.peak,
        rms: this.sums.map((v) => Math.sqrt(v / this.count)),
        correlation: corr,
        limited: this.limited,
      });
      this.n = 0;
      this.count = 0;
      this.peak = [0, 0];
      this.sums = [0, 0];
      this.cross = 0;
      this.limited = false;
    }
    return true;
  }
}
registerProcessor("safety-meter", SafetyMeter);
