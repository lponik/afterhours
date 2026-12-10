import { SpectralExtractor, MusicalTracker } from "../production/music";
import { director } from "../production/director";
/** Reusable FFT buffers, 25 Hz on the control thread; never adds audio latency. */
export class FeatureExtractor {
  private extractor = new SpectralExtractor();
  private tracker = new MusicalTracker();
  private raw = new Float32Array(8192);
  private samples = new Float32Array(2048);
  private last = -1;
  low = 0;
  mid = 0;
  high = 0;
  flux = 0;
  transient = false;
  reset() {
    this.extractor.reset();
    this.tracker.reset();
    this.last = -1;
  }
  update(analyser: AnalyserNode, sampleRate: number) {
    const time = analyser.context.currentTime;
    if (time - this.last < 0.035) return;
    this.last = time;
    if (this.raw.length !== analyser.fftSize)
      this.raw = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(this.raw);
    const ratio = sampleRate / 22050;
    for (let i = 0; i < 2048; i++) {
      const index = Math.max(0, this.raw.length - 1 - (2047 - i) * ratio),
        lo = Math.floor(index);
      this.samples[i] =
        (this.raw[lo] || 0) * (1 - index + lo) +
        (this.raw[lo + 1] || 0) * (index - lo);
    }
    const f = this.extractor.analyze(this.samples, 22050, time),
      state = this.tracker.update(f);
    this.low = f.sub + f.bass;
    this.mid = f.mid;
    this.high = f.high;
    this.flux = f.flux;
    this.transient = state.onset;
    if (director.source !== "file" || !director.timeline)
      director.music = state;
  }
}
