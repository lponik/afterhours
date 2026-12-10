import {
  generateBrir,
  encodeBrir,
  pinkPower,
} from "../audio/brir/worker-exports";
import { parseHrtf, type HrtfData } from "../audio/brir/hrtf";
import type { Settings, Vec } from "../venues/terrace";
import type { Component } from "../audio/brir/generator";
let hrtf: HrtfData | undefined;
self.onmessage = async (
  event: MessageEvent<{
    id: number;
    sampleRate: number;
    settings: Settings;
    point: Vec;
    component: Component;
  }>,
) => {
  const { id, sampleRate, settings, point, component } = event.data;
  try {
    if (!hrtf || hrtf.sampleRate !== sampleRate) {
      const response = await fetch(`/acoustics/hrtf-${sampleRate}.bin`);
      if (!response.ok) throw Error(`HRTF not prepared for ${sampleRate} Hz`);
      hrtf = parseHrtf(await response.arrayBuffer());
    }
    const result = generateBrir(hrtf, settings, point, component),
      buffer = encodeBrir(result);
    self.postMessage(
      {
        id,
        buffer,
        metadata: result.metadata,
        power: pinkPower(result.channels, sampleRate),
      },
      { transfer: [buffer] },
    );
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
