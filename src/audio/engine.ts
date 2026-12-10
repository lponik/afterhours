import { BinauralConvolver } from "./brir/controller";
import { HeadphoneCorrection, type HeadphoneProfile } from "./headphones";
import { director } from "../production/director";
import type { Timeline } from "../production/music";
import { FeatureExtractor } from "./features";
import { venue, defaults, type Settings, type Vec } from "../venues/terrace";
import { paths, amp, bounded, coverage } from "../simulation/model";
export interface Meter {
  peak: number[];
  rms: number[];
  correlation: number;
  limited: boolean;
}
interface Graph {
  gain: GainNode;
  nodes: AudioNode[];
}
export class AudioEngine {
  features = new FeatureExtractor();
  context: AudioContext | null = null;
  sourceInput!: GainNode;
  input!: GainNode;
  brir?: BinauralConvolver;
  correction?: HeadphoneCorrection;
  acousticStatus = "Preparing binaural responses";
  acousticError = "";
  preparation: Promise<void> = Promise.resolve();
  private legacyBus!: GainNode;
  private binauralBus!: GainNode;
  dry!: GainNode;
  wet!: GainNode;
  output!: GainNode;
  inputAnalyser!: AnalyserNode;
  outputAnalyser!: AnalyserNode;
  featureAnalyser!: AnalyserNode;
  limiter!: AudioWorkletNode;
  inputMeter!: AudioWorkletNode;
  meter: Meter = { peak: [0, 0], rms: [0, 0], correlation: 0, limited: false };
  inMeter: Meter = {
    peak: [0, 0],
    rms: [0, 0],
    correlation: 0,
    limited: false,
  };
  settings = { ...defaults };
  point: Vec = venue.positions[3].point;
  graph?: Graph;
  stream?: MediaStream;
  source?: AudioNode;
  media?: HTMLAudioElement;
  mediaNode?: MediaElementAudioSourceNode;
  url?: string;
  timers = new Set<ReturnType<typeof setTimeout>>();
  private initializing?: Promise<void>;
  private featureTimer?: ReturnType<typeof setInterval>;
  private analysisWorker?: Worker;
  private analysisRevision = 0;
  analysisStatus = "No track analysis";
  wave: number[] = [];
  async init() {
    if (this.initializing) return this.initializing;
    if (this.context) {
      await this.context.resume();
      return;
    }
    this.initializing = this.initialize();
    try {
      await this.initializing;
    } catch (error) {
      await this.dispose();
      throw error;
    } finally {
      this.initializing = undefined;
    }
  }
  private async initialize() {
    const c = new AudioContext({ latencyHint: "interactive" });
    try {
      await c.audioWorklet.addModule("/meter-worklet.js");
    } catch (error) {
      await c.close();
      throw error;
    }
    this.context = c;
    this.sourceInput = c.createGain();
    this.sourceInput.channelCount = 2;
    this.sourceInput.channelCountMode = "explicit";
    this.input = c.createGain();
    this.sourceInput.connect(this.input);
    this.dry = c.createGain();
    this.wet = c.createGain();
    this.output = c.createGain();
    this.output.gain.value = this.settings.mute ? 0 : amp(this.settings.output);
    this.dry.gain.value = this.settings.dry ? 1 : 1 - this.settings.wet;
    this.wet.gain.value = this.settings.dry ? 0 : this.settings.wet;
    this.inputAnalyser = c.createAnalyser();
    this.featureAnalyser = c.createAnalyser();
    this.featureAnalyser.fftSize = Math.min(
      32768,
      2 ** Math.ceil(Math.log2((2048 * c.sampleRate) / 22050)),
    );
    this.outputAnalyser = c.createAnalyser();
    this.inputAnalyser.fftSize = this.outputAnalyser.fftSize = 4096;
    this.inputAnalyser.smoothingTimeConstant =
      this.outputAnalyser.smoothingTimeConstant = 0.8;
    this.limiter = new AudioWorkletNode(c, "safety-meter", {
      outputChannelCount: [2],
    });
    this.inputMeter = new AudioWorkletNode(c, "safety-meter", {
      outputChannelCount: [2],
      processorOptions: { limit: false },
    });
    this.limiter.port.onmessage = (e) => (this.meter = e.data);
    this.inputMeter.port.onmessage = (e) => {
      this.inMeter = e.data;
    };
    this.featureTimer = setInterval(
      () => this.features.update(this.featureAnalyser, c.sampleRate),
      30,
    );
    this.sourceInput.connect(this.inputAnalyser);
    this.sourceInput.connect(this.featureAnalyser);
    this.sourceInput.connect(this.inputMeter);
    const silent = c.createGain();
    silent.gain.value = 0;
    this.inputMeter.connect(silent).connect(c.destination);
    this.input.connect(this.dry);
    const monitor = c.createGain();
    this.dry.connect(monitor);
    this.wet.connect(monitor);
    this.correction = new HeadphoneCorrection(c, monitor, this.output);
    this.legacyBus = c.createGain();
    this.legacyBus.gain.value = 0;
    this.legacyBus.connect(this.wet);
    this.binauralBus = c.createGain();
    this.binauralBus.connect(this.wet);
    this.brir = new BinauralConvolver(c, this.input, this.binauralBus);
    this.output
      .connect(this.limiter)
      .connect(this.outputAnalyser)
      .connect(c.destination);
    this.configure(this.settings, this.point);
    await this.preparation;
    if (this.acousticError) throw Error(this.acousticError);
    await c.resume();
  }
  smooth(param: AudioParam, value: number) {
    param.setTargetAtTime(value, this.context!.currentTime, 0.025);
  }
  configure(raw: Settings, point: Vec) {
    const previous = this.settings,
      oldPoint = this.point;
    this.settings = bounded(raw);
    this.point = point;
    if (!this.context) return;
    const c = this.context,
      s = this.settings;
    this.smooth(this.input.gain, amp(s.input - 6));
    this.smooth(this.output.gain, s.mute ? 0 : amp(s.output));
    const blend = s.dry ? 0 : s.wet;
    this.smooth(this.wet.gain, blend * amp(s.clubTrim));
    this.smooth(
      this.dry.gain,
      (1 - blend) *
        (s.match && s.engineVersion === "v3"
          ? this.brir?.referenceDryGain || 1
          : 1),
    );
    const changed =
      !this.graph ||
      oldPoint !== point ||
      [
        "crowd",
        "absorption",
        "reflections",
        "reverb",
        "sub",
        "crossover",
        "yaw",
        "drive",
        "stereoSubs",
      ].some((k) => previous[k as keyof Settings] !== s[k as keyof Settings]);
    if (s.engineVersion === "v2") {
      if (previous.engineVersion !== "v2") this.brir?.cancelPreparation();
      this.smooth(this.binauralBus.gain, 0);
      this.smooth(this.legacyBus.gain, 1);
      if (changed || previous.engineVersion !== "v2") {
        const g = this.build(s, point, this.legacyBus),
          now = c.currentTime;
        g.gain.gain.setValueAtTime(this.graph ? 0 : 1, now);
        g.gain.gain.linearRampToValueAtTime(1, now + 0.24);
        if (this.graph) {
          const old = this.graph;
          old.gain.gain.cancelScheduledValues(now);
          old.gain.gain.setValueAtTime(old.gain.gain.value, now);
          old.gain.gain.linearRampToValueAtTime(0, now + 0.24);
          const timer = setTimeout(() => {
            old.nodes.forEach((n) => n.disconnect());
            this.input.disconnect(old.nodes[0]);
            this.timers.delete(timer);
          }, 400);
          this.timers.add(timer);
        }
        this.graph = g;
      }
      this.acousticStatus = "V2 legacy reference · uncalibrated";
      return;
    }
    this.smooth(this.legacyBus.gain, 0);
    this.smooth(this.binauralBus.gain, 1);
    this.preparation = this.brir!.prepare(s, point, s.isolation)
      .then(() => {
        if (this.settings.engineVersion !== "v3") return;
        this.acousticStatus = this.brir!.status;
        this.acousticError = "";
        if (this.settings.match) {
          const currentBlend = this.settings.dry ? 0 : this.settings.wet;
          this.smooth(
            this.dry.gain,
            (1 - currentBlend) * this.brir!.referenceDryGain,
          );
        }
      })
      .catch((error) => {
        this.acousticError =
          error instanceof Error ? error.message : String(error);
        this.acousticStatus = this.acousticError;
      });
  }
  setHeadphones(profile: HeadphoneProfile | undefined, enabled: boolean) {
    if (!this.correction) throw Error("Start the audio engine first");
    this.correction.apply(enabled, profile);
  }
  build(s: Settings, p: Vec, destination = this.wet): Graph {
    const c = this.context!,
      nodes: AudioNode[] = [];
    const keep = <T extends AudioNode>(n: T) => {
      nodes.push(n);
      return n;
    };
    const entry = keep(c.createGain());
    this.input.connect(entry);
    const split = keep(c.createChannelSplitter(2));
    entry.connect(split);
    const mono = keep(c.createGain());
    mono.gain.value = 0.5;
    split.connect(mono, 0);
    split.connect(mono, 1);
    const sum = keep(c.createGain());
    const subSum = keep(c.createGain());
    const filter = (type: BiquadFilterType, f: number) => {
      const n = keep(c.createBiquadFilter());
      n.type = type;
      n.frequency.value = Math.min(f, c.sampleRate * 0.45);
      n.Q.value =
        type === "lowpass" || type === "highpass"
          ? 20 * Math.log10(Math.SQRT1_2)
          : 1;
      return n;
    };
    const spatial = (from: AudioNode, source: Vec) => {
      const pan = keep(c.createPanner());
      pan.panningModel = "HRTF";
      pan.rolloffFactor = 0;
      pan.distanceModel = "inverse";
      const dx = source[0] - p[0],
        dy = source[1] - p[1],
        dz = source[2] - p[2],
        a = (s.yaw * Math.PI) / 180;
      pan.positionX.value = dx * Math.cos(a) - dz * Math.sin(a);
      pan.positionY.value = dy;
      pan.positionZ.value = dx * Math.sin(a) + dz * Math.cos(a);
      from.connect(pan).connect(sum);
    };
    for (const speaker of venue.speakers.filter((v) => v.enabled)) {
      let feed: AudioNode = mono;
      if (speaker.type !== "sub" || s.stereoSubs) {
        const ch = keep(c.createGain());
        split.connect(
          ch,
          speaker.channel === 2
            ? speaker.position[0] < 0
              ? 0
              : 1
            : speaker.channel,
        );
        feed = ch;
      }
      const type = speaker.type === "sub" ? "lowpass" : "highpass";
      const a = filter(type, s.crossover),
        b = filter(type, s.crossover);
      feed.connect(a).connect(b);
      let band: AudioNode = b;
      if (speaker.type === "sub") {
        const h = filter("highpass", 28);
        b.connect(h);
        band = h;
      }
      for (const path of paths(speaker, p, s)) {
        const delay = keep(c.createDelay(1));
        delay.delayTime.value = path.delay;
        const gain = keep(c.createGain());
        gain.gain.value = path.gain;
        const color = filter("lowpass", path.cutoff);
        band.connect(delay).connect(gain).connect(color);
        if (speaker.type === "sub") color.connect(subSum);
        else spatial(color, path.source);
      }
    }
    spatial(subSum, [p[0], p[1], p[2] - 1]);
    // Independent late tail: starts after first-order paths, never replaces direct sound.
    const conv = keep(c.createConvolver());
    conv.normalize = false;
    const len = Math.floor(
      c.sampleRate * (0.45 + (1 - s.absorption) * 0.6) * (1 - 0.45 * s.crowd),
    );
    const ir = c.createBuffer(2, len, c.sampleRate);
    let seed = 731;
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        last = 0.65 * last + 0.35 * (seed / 2147483648);
        const t = i / c.sampleRate;
        data[i] =
          t < 0.12
            ? 0
            : last * Math.exp((-6.91 * t) / (len / c.sampleRate)) * 0.045;
      }
    }
    conv.buffer = ir;
    const tail = keep(c.createGain());
    tail.gain.value = s.reverb;
    const hp = filter("highpass", 180);
    mono.connect(hp).connect(conv).connect(tail).connect(sum);
    let final: AudioNode = sum;
    if (s.drive > 0) {
      const shaper = keep(c.createWaveShaper());
      const curve = new Float32Array(4096);
      for (let i = 0; i < curve.length; i++) {
        const x = (i * 2) / (curve.length - 1) - 1;
        curve[i] =
          Math.tanh(x * (1 + s.drive * 2)) / Math.tanh(1 + s.drive * 2);
      }
      shaper.curve = curve;
      shaper.oversample = "2x";
      sum.connect(shaper);
      final = shaper;
    }
    const gain = keep(c.createGain());
    final.connect(gain).connect(destination);
    return { gain, nodes };
  }
  stopLive() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    if (this.source && this.source !== this.mediaNode) {
      if (this.source instanceof AudioBufferSourceNode) this.source.stop();
      this.source.disconnect();
    }
    this.source = undefined;
  }
  async analyzeTrack(file: File) {
    const revision = ++this.analysisRevision;
    this.analysisWorker?.terminate();
    this.analysisWorker = undefined;
    this.analysisStatus = "Analyzing track…";
    this.wave = [];
    if (file.size > 200 * 1024 * 1024) {
      this.analysisStatus = "Large file · causal analysis";
      return;
    }
    try {
      const audio = await this.context!.decodeAudioData(
        await file.arrayBuffer(),
      );
      if (revision !== this.analysisRevision) return;
      const fs = 22050,
        mono = new Float32Array(Math.ceil(audio.duration * fs));
      // Native OfflineAudioContext performs antialiased rate conversion outside playback.
      const offline = new OfflineAudioContext(1, mono.length, fs),
        source = offline.createBufferSource();
      source.buffer = audio;
      source.connect(offline.destination);
      source.start();
      const rendered = await offline.startRendering();
      mono.set(rendered.getChannelData(0));
      if (revision !== this.analysisRevision) return;
      const worker = new Worker(
        new URL("../workers/music.ts", import.meta.url),
        { type: "module" },
      );
      this.analysisWorker = worker;
      worker.onmessage = (
        event: MessageEvent<{ id: number; timeline: Timeline }>,
      ) => {
        if (event.data.id !== this.analysisRevision) return;
        director.timeline = event.data.timeline;
        this.wave = event.data.timeline.wave;
        this.analysisStatus = `Timeline ready · ${event.data.timeline.frames.filter((f, i, a) => i === 0 || f.dropId !== a[i - 1].dropId).length - 1} likely drops`;
        worker.terminate();
        this.analysisWorker = undefined;
      };
      worker.onerror = () => {
        this.analysisStatus = "Pre-analysis unavailable · causal mode";
        worker.terminate();
        this.analysisWorker = undefined;
      };
      worker.postMessage(
        {
          id: revision,
          samples: mono,
          sampleRate: fs,
          duration: audio.duration,
        },
        [mono.buffer],
      );
    } catch {
      if (revision === this.analysisRevision)
        this.analysisStatus = "Decoder unavailable · causal analysis";
    }
  }
  private resetProduction(source: "file" | "live" | "diagnostic" | "none") {
    this.analysisRevision++;
    this.analysisWorker?.terminate();
    this.analysisWorker = undefined;
    this.features.reset();
    this.wave = [];
    director.reset(source);
    this.analysisStatus = "Causal analysis";
  }
  async file(file: File) {
    await this.init();
    this.stopLive();
    this.resetProduction("file");
    this.media?.pause();
    if (this.url) URL.revokeObjectURL(this.url);
    this.mediaNode?.disconnect();
    this.url = URL.createObjectURL(file);
    const audio = new Audio(this.url);
    audio.preload = "metadata";
    audio.loop = true;
    this.media = audio;
    audio.addEventListener("seeking", () => this.features.reset());
    let previousTime = 0;
    audio.addEventListener("timeupdate", () => {
      if (audio.currentTime < previousTime) this.features.reset();
      previousTime = audio.currentTime;
    });
    this.mediaNode = this.context!.createMediaElementSource(audio);
    this.mediaNode.connect(this.sourceInput);
    this.source = this.mediaNode;
    await new Promise<void>((resolve, reject) => {
      audio.onloadedmetadata = () => resolve();
      audio.onerror = () =>
        reject(Error("This browser cannot decode this file. Try WAV or MP3."));
    });
  }
  async live(deviceId: string) {
    await this.init();
    this.media?.pause();
    this.mediaNode?.disconnect();
    this.stopLive();
    this.resetProduction("live");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: { ideal: 2 },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.stream = stream;
    this.source = this.context!.createMediaStreamSource(stream);
    this.source.connect(this.sourceInput);
    return stream.getAudioTracks()[0].getSettings();
  }
  async diagnostic() {
    await this.init();
    this.resetProduction("diagnostic");
    this.stopLive();
    this.media?.pause();
    this.mediaNode?.disconnect();
    const c = this.context!,
      buffer = c.createBuffer(2, c.sampleRate * 8, c.sampleRate);
    let seed = 42;
    for (let i = 0; i < buffer.length; i++) {
      const t = i / c.sampleRate,
        beat = t % 0.5;
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const kick =
        Math.sin(2 * Math.PI * (48 * beat + 5 * (1 - Math.exp(-beat * 25)))) *
        Math.exp(-beat * 12) *
        0.4;
      for (let ch = 0; ch < 2; ch++)
        buffer.getChannelData(ch)[i] =
          kick +
          0.055 *
            Math.sin(2 * Math.PI * (ch ? 330 : 220) * t) *
            (1 - 0.6 * Math.cos(t * 2)) +
          0.025 * (seed / 2147483648) * Math.exp(-(t % 0.25) * 50);
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.sourceInput);
    src.start();
    this.source = src;
    return src;
  }
  async dispose() {
    clearInterval(this.featureTimer);
    this.brir?.dispose();
    this.correction?.dispose();
    this.brir = undefined;
    this.correction = undefined;
    this.resetProduction("none");
    this.media?.pause();
    this.stopLive();
    this.timers.forEach(clearTimeout);
    this.graph?.nodes.forEach((n) => n.disconnect());
    if (this.url) URL.revokeObjectURL(this.url);
    await this.context?.close();
    this.context = null;
    this.graph = undefined;
    this.mediaNode = undefined;
    this.media = undefined;
    this.url = undefined;
    this.timers.clear();
    this.meter = { peak: [0, 0], rms: [0, 0], correlation: 0, limited: false };
    this.inMeter = {
      peak: [0, 0],
      rms: [0, 0],
      correlation: 0,
      limited: false,
    };
  }
}
export const engine = new AudioEngine();
