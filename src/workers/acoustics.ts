import { coverage } from "../simulation/model";
import type { Settings } from "../venues/terrace";
self.onmessage = (
  e: MessageEvent<{
    settings: Settings;
    frequency: number;
    id: number;
    sampleRate: number;
  }>,
) => {
  const { settings, frequency, id, sampleRate } = e.data;
  const values = [];
  for (let z = 0; z < 40; z++)
    for (let x = 0; x < 28; x++)
      values.push(
        coverage(
          [-8.5 + (x * 17) / 27, 1.65, -8 + (z * 21) / 39],
          settings,
          frequency,
          sampleRate,
        ),
      );
  self.postMessage({ values, id });
};
