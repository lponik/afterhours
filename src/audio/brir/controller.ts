import { defaults, venue, type Settings, type Vec } from "../../venues/terrace";
import { decodeBrir, nativeBuffer } from "./format";
import { pinkPower, type Component, type Brir } from "./generator";
interface Manifest {
  calibration: Record<string, { gain: number; headroomDb: number }>;
  assets: {
    positionId: string;
    sampleRate: number;
    file: string;
    pinkPower: number;
  }[];
}
interface StateGraph {
  entry: ConvolverNode;
  gain: GainNode;
  retire?: ReturnType<typeof setTimeout>;
}
export const acousticKeys: (keyof Settings)[] = [
  "crowd",
  "absorption",
  "reflections",
  "reverb",
  "sub",
  "crossover",
  "yaw",
  "stereoSubs",
];
export const responseKey = (
  s: Settings,
  p: Vec,
  fs: number,
  component: Component = "full",
) => JSON.stringify([fs, ...p, component, ...acousticKeys.map((k) => s[k])]);
export function sameDefault(s: Settings) {
  return acousticKeys.every((k) => s[k] === defaults[k]);
}
export class BinauralConvolver {
  status = "Preparing binaural responses";
  metadata?: Brir["metadata"];
  referenceGain = 1;
  referenceDryGain = 1;
  generationMs = 0;
  initializationMs = 0;
  transitionCount = 0;
  cacheBytes = 0;
  private manifest?: Manifest;
  private cache = new Map<string, { buffer: AudioBuffer; power: number }>();
  private graphs = new Set<StateGraph>();
  private current?: StateGraph;
  private worker?: Worker;
  private cancelPending?: () => void;
  private revision = 0;
  private disposed = false;
  private desired = "";
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private manifestPromise: Promise<Manifest>;
  constructor(
    private c: AudioContext,
    private input: AudioNode,
    private output: AudioNode,
  ) {
    this.manifestPromise = fetch("/acoustics/manifest.json").then(async (r) => {
      if (!r.ok)
        throw Error("BRIR manifest missing; run npm run acoustics:generate");
      const m: Manifest = await r.json();
      const calibration = m.calibration[c.sampleRate];
      if (!calibration)
        throw Error(
          `Prepared BRIRs support 44.1/48/96 kHz, not ${c.sampleRate} Hz`,
        );
      this.manifest = m;
      this.referenceGain = calibration.gain;
      return m;
    });
  }
  async prepare(s: Settings, p: Vec, component: Component = "full") {
    const key = responseKey(s, p, this.c.sampleRate, component);
    if (key === this.desired && this.current) return;
    this.desired = key;
    const revision = ++this.revision;
    this.cancelPending?.();
    this.cancelPending = undefined;
    try {
      await this.manifestPromise;
      if (this.disposed || revision !== this.revision) return;
      let item = this.cache.get(key);
      if (!item) {
        this.status = "Preparing acoustic response…";
        let decoded: {
          sampleRate: number;
          channels: Float32Array[];
          power?: number;
        };
        const position = venue.positions.find((v) =>
          v.point.every((x, i) => x === p[i]),
        );
        if (sameDefault(s) && component === "full" && position) {
          const asset = this.manifest!.assets.find(
            (a) =>
              a.positionId === position.id &&
              a.sampleRate === this.c.sampleRate,
          );
          if (!asset) throw Error("Position response missing");
          const response = await fetch(`/acoustics/${asset.file}`);
          if (!response.ok) throw Error("Prepared position response missing");
          decoded = {
            ...decodeBrir(await response.arrayBuffer()),
            power: asset.pinkPower,
          };
        } else {
          decoded = await new Promise((resolve, reject) => {
            const worker = this.worker || new Worker(
              new URL("../../workers/brir.ts", import.meta.url),
              { type: "module" },
            );
            this.worker = worker;
            let dispatch: ReturnType<typeof setTimeout>;
            this.cancelPending = () => {
              clearTimeout(dispatch);
              reject(new DOMException("Superseded preparation", "AbortError"));
            };
            worker.onerror = () => {
              worker.terminate();
              this.worker = undefined;
              reject(Error("Acoustic response worker failed"));
            };
            worker.onmessage = (e) => {
              if (e.data.id !== revision) return;
              this.cancelPending = undefined;
              if (e.data.error) reject(Error(e.data.error));
              else {
                this.metadata = e.data.metadata;
                this.generationMs = this.metadata?.generationMs || 0;
                resolve({ ...decodeBrir(e.data.buffer), power: e.data.power });
              }
            };
            dispatch = setTimeout(() => worker.postMessage({
              id: revision,
              sampleRate: this.c.sampleRate,
              settings: s,
              point: p,
              component,
            }), 40);
          });
        }
        if (this.disposed || revision !== this.revision) return;
        const start = performance.now();
        item = {
          buffer: nativeBuffer(this.c, decoded),
          power:
            decoded.power ?? pinkPower(decoded.channels, this.c.sampleRate),
        };
        this.cache.set(key, item);
        this.initializationMs = performance.now() - start;
        this.trimCache(key);
      }
      if (this.disposed || revision !== this.revision) return;
      this.referenceDryGain = Math.sqrt(item.power) * this.referenceGain;
      this.activate(item.buffer);
      this.status = "Binaural convolution ready";
      if (sameDefault(s) && component === "full") void this.preloadDefaults(s);
    } catch (error) {
      if (revision === this.revision) {
        this.status = error instanceof Error ? error.message : String(error);
        this.desired = "";
        throw error;
      }
    }
  }
  private async preloadDefaults(s: Settings) {
    await Promise.all(venue.positions.map(async (p) => {
      if (this.disposed) return;
      const key = responseKey(s, p.point, this.c.sampleRate);
      if (this.cache.has(key)) return;
      const asset = this.manifest!.assets.find(
        (a) => a.positionId === p.id && a.sampleRate === this.c.sampleRate,
      );
      if (!asset) return;
      try {
        const r = await fetch(`/acoustics/${asset.file}`);
        if (!r.ok) return;
        const decoded = decodeBrir(await r.arrayBuffer());
        if (this.disposed) return;
        this.cache.set(key, {
          buffer: nativeBuffer(this.c, decoded),
          power: asset.pinkPower,
        });
        this.trimCache(this.desired);
        await new Promise<void>((r) => setTimeout(r, 0));
      } catch {
        /* Other positions can prepare on demand. */
      }
    }));
  }
  private trimCache(active: string) {
    while (this.cache.size > 12) {
      const key = [...this.cache.keys()].find((k) => k !== active);
      if (!key) break;
      this.cache.delete(key);
    }
    this.cacheBytes = [...this.cache.values()].reduce(
      (s, x) => s + x.buffer.length * 16,
      0,
    );
  }
  private activate(buffer: AudioBuffer) {
    const started = performance.now(),
      c = this.c,
      node = c.createConvolver();
    node.normalize = false;
    node.channelCount = 2;
    node.channelCountMode = "explicit";
    node.buffer = buffer;
    const gain = c.createGain();
    gain.gain.value = 0;
    this.input.connect(node).connect(gain).connect(this.output);
    const graph = { entry: node, gain };
    this.graphs.add(graph);
    if (!this.current) {
      gain.gain.value = this.referenceGain;
      this.current = graph;
      this.transitionCount++;
      return;
    }
    const revision = this.revision;
    const timer = setTimeout(
      () => {
        this.timers.delete(timer);
        if (this.disposed || revision !== this.revision) {
          this.remove(graph);
          return;
        }
        const now = c.currentTime,
          warm = now + 0.01;
        graph.gain.gain.setValueAtTime(0, now);
        graph.gain.gain.linearRampToValueAtTime(
          this.referenceGain,
          warm + 0.075,
        );
        const old = this.current;
        if (old) {
          old.gain.gain.cancelScheduledValues(now);
          old.gain.gain.setValueAtTime(old.gain.gain.value, now);
          old.gain.gain.linearRampToValueAtTime(0, warm + 0.075);
          const t = setTimeout(() => {
            this.timers.delete(t);
            this.remove(old);
          }, 120);
          this.timers.add(t);
        }
        this.current = graph;
        this.transitionCount++;
        this.initializationMs += performance.now() - started;
      },
      this.current ? 35 : 0,
    );
    this.timers.add(timer);
  }
  private remove(graph: StateGraph) {
    try {
      this.input.disconnect(graph.entry);
    } catch {}
    graph.entry.disconnect();
    graph.gain.disconnect();
    this.graphs.delete(graph);
  }
  cancelPreparation() {
    this.revision++;
    this.desired = "";
    this.cancelPending?.();
    this.cancelPending = undefined;
    this.worker?.terminate();
    this.worker = undefined;
  }
  dispose() {
    this.disposed = true;
    this.revision++;
    this.cancelPending?.();
    this.cancelPending = undefined;
    this.worker?.terminate();
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.graphs.forEach((g) => this.remove(g));
    this.cache.clear();
    this.cacheBytes = 0;
  }
}
