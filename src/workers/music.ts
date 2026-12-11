import { inferDropRegions, withDropRegions } from "../production/drop-regions";
import { indexStructure } from "../production/structure";
import {
  SpectralExtractor,
  MusicalTracker,
  type Timeline,
} from "../production/music";
self.onmessage = (
  event: MessageEvent<{
    samples: Float32Array;
    sampleRate: number;
    duration: number;
    id: number;
  }>,
) => {
  const { samples, sampleRate, duration, id } = event.data,
    extractor = new SpectralExtractor(),
    tracker = new MusicalTracker();
  const frames = [];
  const block = new Float32Array(2048),
    hop = Math.round(sampleRate * 0.04);
  const wave = Array.from({ length: 500 }, () => 0);
  for (let offset = 0; offset < samples.length; offset += hop) {
    block.fill(0);
    block.set(
      samples.subarray(Math.max(0, offset - 2048), offset),
      Math.max(0, 2048 - offset),
    );
    frames.push({
      ...tracker.update(
        extractor.analyze(block, sampleRate, offset / sampleRate),
      ),
    });
  }
  for (let i = 0; i < samples.length; i++) {
    const bin = Math.min(499, Math.floor((i / samples.length) * 500));
    wave[bin] = Math.max(wave[bin], Math.abs(samples[i]));
  }
  const timeline: Timeline = {
    frames,
    duration,
    wave,
    sampleRate,
    structure: indexStructure(frames),
  };
  self.postMessage({
    id,
    timeline: withDropRegions(timeline, inferDropRegions(timeline)),
  });
};
