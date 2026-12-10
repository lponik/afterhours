import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Upload,
  Volume2,
  VolumeX,
  X,
  Radio,
} from "lucide-react";
import { Venue } from "./scene/Venue";
import { Analysis, FloorPlan } from "./components/Analysis";
import { ProductionPanel } from "./components/ProductionPanel";
import { venue, type Settings } from "./venues/terrace";
import { useStore } from "./state/store";
import { engine } from "./audio/engine";
import { db } from "./simulation/model";
import { director } from "./production/director";
const clock = (t: number) =>
  Number.isFinite(t)
    ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`
    : "0:00";
function Slider({
  name,
  param,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
}: {
  name: string;
  param: keyof Settings;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const value = useStore((s) => s.settings[param]) as number,
    set = useStore((s) => s.set);
  return (
    <label className="slider">
      <span>
        {name}
        <b>
          {unit === "%"
            ? Math.round(value * 100)
            : value.toFixed(step < 1 ? 2 : 0)}
          {unit}
        </b>
      </span>
      <input
        type="range"
        aria-label={name}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => set({ [param]: +e.target.value })}
      />
    </label>
  );
}
function App() {
  const { settings, position, quality, set, select, graphics, reset } =
    useStore();
  const [panel, setPanel] = useState(false),
    [analysis, setAnalysis] = useState(false),
    [guide, setGuide] = useState(false),
    [live, setLive] = useState(false),
    [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [device, setDevice] = useState(""),
    [status, setStatus] = useState("Engine ready to start"),
    [error, setError] = useState(""),
    [name, setName] = useState("Your next track starts here"),
    [playing, setPlaying] = useState(false),
    [tick, setTick] = useState(0),
    [loop, setLoop] = useState(true),
    [wave, setWave] = useState<number[]>([]),
    [acoustics, setAcoustics] = useState(false),
    [immersed, setImmersed] = useState(false),
    [revealed, setRevealed] = useState(false);
  const nativeImmersion = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setImmersed(false);
        setRevealed(false);
      }
    };
    const full = () => {
      if (nativeImmersion.current && !document.fullscreenElement) {
        nativeImmersion.current = false;
        setImmersed(false);
      }
    };
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", full);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", full);
      clearTimeout(hideTimer.current);
    };
  }, []);
  const immersion = async () => {
    if (immersed) {
      nativeImmersion.current = false;
      setImmersed(false);
      if (document.fullscreenElement) await document.exitFullscreen();
    } else {
      setImmersed(true);
      setRevealed(false);
      if (document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen();
          nativeImmersion.current = Boolean(document.fullscreenElement);
        } catch {
          nativeImmersion.current = false;
        }
      }
    }
  };
  const diagnostic = useRef<AudioBufferSourceNode | null>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const point = venue.positions.find((p) => p.id === position)!;
  useEffect(() => {
    const timer = setTimeout(() => engine.configure(settings, point.point), 90);
    return () => clearTimeout(timer);
  }, [settings, point]);
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      if (engine.wave.length) setWave(engine.wave);
      if (engine.media && !diagnostic.current && !engine.stream)
        setPlaying(!engine.media.paused);
    }, 120);
    return () => {
      clearInterval(timer);
      void engine.dispose();
    };
  }, []); // engine owns nodes and streams
  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("Action needs attention");
    }
  };
  const refresh = async () => {
    if (!navigator.mediaDevices)
      throw Error("Live input requires localhost or HTTPS.");
    const list = await navigator.mediaDevices.enumerateDevices();
    setDevices(list.filter((d) => d.kind === "audioinput"));
  };
  useEffect(() => {
    void refresh().catch(() => {});
    const listener = () => {
      void refresh().catch(() => {});
      if (
        engine.stream?.getAudioTracks().some((t) => t.readyState === "ended")
      ) {
        engine.stopLive();
        setLive(false);
        setStatus("Input disconnected");
      }
    };
    navigator.mediaDevices?.addEventListener("devicechange", listener);
    return () =>
      navigator.mediaDevices?.removeEventListener("devicechange", listener);
  }, []);
  const upload = async (file: File) => {
    diagnostic.current = null;
    setLive(false);
    setPlaying(false);
    setWave([]);
    await engine.file(file);
    if (engine.media) engine.media.loop = loop;
    setName(file.name);
    setStatus("Local file · nothing uploaded");
    void engine.analyzeTrack(file);
  };
  const demo = async () => {
    diagnostic.current = await engine.diagnostic();
    setLive(false);
    setPlaying(true);
    setName("System check · synthetic groove");
    setWave([]);
    setStatus("Diagnostic signal · conservative monitoring");
  };
  const toggle = async () => {
    await engine.init();
    if (live) return;
    if (diagnostic.current) {
      engine.stopLive();
      diagnostic.current = null;
      setPlaying(false);
      return;
    }
    if (!engine.media) {
      await demo();
      return;
    }
    if (engine.mediaNode && engine.source !== engine.mediaNode) {
      engine.mediaNode.connect(engine.sourceInput);
      engine.source = engine.mediaNode;
    }
    if (engine.media.paused) await engine.media.play();
    else engine.media.pause();
    setPlaying(!engine.media.paused);
  };
  const startLive = async () => {
    diagnostic.current = null;
    const s = await engine.live(device);
    setLive(true);
    setPlaying(false);
    setName("Live audio input");
    await refresh();
    setStatus(`Live · ${s.channelCount || "?"} ch · ${s.sampleRate || "?"} Hz`);
    if (
      s.channelCount !== 2 ||
      s.echoCancellation !== false ||
      s.noiseSuppression !== false ||
      s.autoGainControl !== false
    )
      setError(
        "Capture is not verified as clean stereo: " +
          JSON.stringify({
            channels: s.channelCount,
            echoCancellation: s.echoCancellation,
            noiseSuppression: s.noiseSuppression,
            autoGainControl: s.autoGainControl,
          }) +
          ". Check the selected device and browser.",
      );
  };
  const output = Math.max(...engine.meter.peak),
    input = Math.max(...engine.inMeter.peak);
  void input;
  const duration = engine.media?.duration || 0,
    current = engine.media?.currentTime || 0;
  void tick;
  return (
    <main
      className={`app-v2 ${immersed ? "immersed" : ""} ${revealed ? "revealed" : ""}`}
      onPointerMove={() => {
        if (!immersed) return;
        setRevealed(true);
        clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => setRevealed(false), 2500);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void run(() => upload(file));
      }}
    >
      <header className="toolbar chrome">
        <div className="brand">
          <AudioLines size={25} />
          <span>
            AFTERHOURS<small>THE LISTENING ROOM / V2</small>
          </span>
        </div>
        <label className="venue-select">
          <select aria-label="Venue">
            <option>Palma Terrace</option>
          </select>
        </label>
        <div className="toolbar-end">
          <button onClick={() => setGuide(true)} aria-label="DAW / live input">
            <Radio size={16} />
            {live ? "Live input" : "Audio input"}
          </button>
          <button
            className={panel ? "selected" : ""}
            aria-label="Toggle production settings"
            onClick={() => setPanel(!panel)}
          >
            <Settings2 size={16} />
            Production
          </button>
          <button
            className="icon"
            aria-label={
              immersed ? "Exit immersion mode" : "Enter immersion mode"
            }
            onClick={() => void run(immersion)}
          >
            <Maximize2 size={18} />
          </button>
        </div>
      </header>
      <div className={`stage-grid ${panel ? "with-panel" : ""}`}>
        <section className="nightclub" aria-label="Nightclub viewport">
          <Venue />
        </section>
        {panel && (
          <div className="chrome production-shell">
            <ProductionPanel />
          </div>
        )}
      </div>
      <div className="position-bar chrome">
        <label>
          LISTEN FROM
          <select
            aria-label="Listening position"
            value={position}
            onChange={(e) => select(e.target.value)}
          >
            {venue.positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <span className="position-description">{point.description}</span>
        <div>
          <button
            onClick={() => setAcoustics(!acoustics)}
            className={acoustics ? "selected" : ""}
          >
            Room settings
          </button>
          <button onClick={() => void run(immersion)}>Immerse</button>
        </div>
      </div>
      {acoustics && (
        <section
          className="acoustic-panel chrome"
          aria-label="Acoustic settings"
        >
          <div>
            <h3>Monitoring</h3>
            <label className="check">
              <input
                type="checkbox"
                checked={settings.match}
                onChange={(e) => set({ match: e.target.checked })}
              />
              Reference-noise matched dry bypass
            </label>
            <details>
              <summary>Acoustic preferences</summary>

              <Slider name="Surface absorption" param="absorption" unit="%" />
              <Slider name="Early reflections" param="reflections" unit="%" />
              <Slider
                name="Late reverberation"
                param="reverb"
                max={0.5}
                unit="%"
              />
            </details>
          </div>
          <div>
            <Slider
              name="Subwoofer trim"
              param="sub"
              min={-12}
              max={9}
              step={0.5}
              unit=" dB"
            />
            <Slider
              name="Head orientation"
              param="yaw"
              min={-180}
              max={180}
              step={1}
              unit="°"
            />
            <Slider
              name="Club gain compensation"
              param="clubTrim"
              min={0}
              max={3}
              step={0.1}
              unit=" dB"
            />
            <Slider name="Club balance" param="wet" unit="%" />
          </div>
          <div>
            <button aria-label="Reset venue" onClick={reset}>
              <RotateCcw size={14} />
              Reset room
            </button>
            <details>
              <summary>Advanced diagnostics</summary>
              <label className="field">
                Audio renderer
                <select
                  aria-label="Audio renderer"
                  value={settings.engineVersion}
                  onChange={(e) =>
                    set({
                      engineVersion: e.target
                        .value as Settings["engineVersion"],
                    })
                  }
                >
                  <option value="v3">V3 · measured-HRTF BRIR</option>
                  <option value="v2">V2 legacy · unmatched reference</option>
                </select>
              </label>
              <label className="field">
                Isolate acoustic component
                <select
                  aria-label="Acoustic component"
                  value={settings.isolation}
                  onChange={(e) =>
                    set({ isolation: e.target.value as Settings["isolation"] })
                  }
                >
                  {["full", "direct", "early", "late", "mains", "subs"].map(
                    (v) => (
                      <option key={v}>{v}</option>
                    ),
                  )}
                </select>
              </label>
              <p className="fine">
                {engine.acousticStatus}
                <br />
                Prepared cache{" "}
                {((engine.brir?.cacheBytes || 0) / 1048576).toFixed(1)} MiB ·
                response preparation {engine.brir?.generationMs.toFixed(0) || 0}{" "}
                ms. V2 reference retains its original gain; use offline
                noise-matched comparisons.
              </p>

              <Slider
                name="Input gain"
                param="input"
                min={-36}
                max={12}
                step={1}
                unit=" dB"
              />
              <Slider
                name="Crossover"
                param="crossover"
                min={60}
                max={140}
                step={1}
                unit=" Hz"
              />
              <Slider name="PA drive · V2 only" param="drive" unit="%" />
              <button
                aria-label="Toggle developer diagnostics"
                onClick={() => setAnalysis(!analysis)}
              >
                Acoustic analysis
              </button>
              <button onClick={() => void run(demo)}>Diagnostic groove</button>
              <a href="/v3-validation.html" target="_blank" rel="noreferrer">
                Offline DSP tests
              </a>
            </details>
          </div>
        </section>
      )}
      <section className="transport chrome">
        <div className="source">
          <button
            className="upload"
            aria-label="Choose local audio file"
            onClick={() => fileInput.current?.click()}
          >
            <Upload size={17} />
          </button>
          <input
            type="file"
            accept="audio/*,.flac,.aiff,.aif"
            hidden
            ref={fileInput}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void run(() => upload(file));
            }}
          />
          <div>
            <strong title={name}>
              {name === "Your next track starts here"
                ? "Choose a track. Enter the room."
                : name}
            </strong>
            <span>
              {live
                ? status
                : engine.analysisStatus === "No track analysis"
                  ? "Local audio · headphones recommended"
                  : engine.analysisStatus}
            </span>
          </div>
        </div>
        <button
          className="play"
          aria-label={playing ? "Pause playback" : "Play audio"}
          disabled={live}
          onClick={() => void run(toggle)}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <div className="waveform">
          <svg
            viewBox="0 0 500 36"
            preserveAspectRatio="none"
            aria-label={
              wave.length ? "Decoded track waveform" : "No decoded waveform"
            }
          >
            {wave.length ? (
              wave.map((v, i) => (
                <line
                  key={i}
                  x1={i}
                  x2={i}
                  y1={18 - v * 17}
                  y2={18 + v * 17}
                  stroke={i / 500 < current / duration ? "#c8e9b5" : "#46534f"}
                />
              ))
            ) : (
              <line x1="0" x2="500" y1="18" y2="18" stroke="#394441" />
            )}
          </svg>
          <input
            type="range"
            aria-label="Seek track"
            min="0"
            max={Number.isFinite(duration) ? duration : 0}
            step=".1"
            value={current}
            disabled={!duration || live || !!diagnostic.current}
            onChange={(e) => {
              if (engine.media) engine.media.currentTime = +e.target.value;
            }}
          />
          <span>
            {clock(current)} / {clock(duration)}
          </span>
        </div>
        <button
          className={loop ? "selected" : ""}
          aria-label="Toggle loop"
          onClick={() => {
            setLoop(!loop);
            if (engine.media) engine.media.loop = !loop;
          }}
        >
          Loop
        </button>
        <div className="ab">
          <button
            className={settings.dry ? "selected" : ""}
            onClick={() => set({ dry: true })}
          >
            A · Dry
          </button>
          <button
            className={!settings.dry ? "selected" : ""}
            onClick={() => set({ dry: false })}
          >
            B · Club
          </button>
        </div>
        <div className="monitor">
          <button
            className="icon"
            aria-label="Mute output"
            onClick={() => set({ mute: !settings.mute })}
          >
            {settings.mute ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            aria-label="Monitoring volume"
            min="-60"
            max="0"
            value={settings.output}
            onChange={(e) => set({ output: +e.target.value })}
          />
          <b>{settings.output} dB</b>
          <span
            className={`output-indicator ${engine.meter.limited ? "limiting" : ""}`}
            title={`Output peak ${db(output).toFixed(1)} dBFS`}
            aria-label={
              engine.meter.limited ? "Output limiting" : "Output protected"
            }
          />
        </div>
      </section>
      {error && (
        <div className="error chrome" role="alert">
          {error}
          <button
            className="icon"
            aria-label="Dismiss notice"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {analysis && (
        <section
          className="developer chrome"
          aria-label="Developer diagnostics"
        >
          <div className="developer-status">
            <span>
              {director.music.section} ·{" "}
              {director.music.bpm
                ? `${Math.round(director.music.bpm)} BPM (${Math.round(director.music.beatConfidence * 100)}%)`
                : "Tempo unlocked"}{" "}
              · {director.state.scene} · frame {director.frameMs.toFixed(1)} ms
              (2 s average) · {director.drawCalls} draw calls ·{" "}
              {Math.round(director.triangles / 1000)}k triangles
            </span>
            <button onClick={() => setAnalysis(false)}>
              Close diagnostics
            </button>
          </div>
          {settings.engineVersion === "v2" ? (
            <Analysis />
          ) : (
            <div className="v3-diagnostic-links">
              <p>
                V3 diagnostics use the actual four impulse-response channels.
                Legacy pressure and spectrum comparisons remain available with
                the V2 renderer.
              </p>
              <a href="/v3-validation.html" target="_blank" rel="noreferrer">
                Native V3 convolution, timing and headphone tests
              </a>
              <a
                href="/acoustics/manifest.json"
                target="_blank"
                rel="noreferrer"
              >
                Prepared response metadata and calibration
              </a>
            </div>
          )}
          <details>
            <summary>External floor plan</summary>
            <FloorPlan />
          </details>
          {director.timeline && (
            <details>
              <summary>Detected musical timeline</summary>
              <div className="event-timeline">
                {director.timeline.frames
                  .filter(
                    (f, i, a) => i === 0 || f.section !== a[i - 1].section,
                  )
                  .map((f, i) => (
                    <span key={i}>
                      {clock(f.time)} {f.section}{" "}
                      {f.bpm ? `${Math.round(f.bpm)} BPM` : ""}
                    </span>
                  ))}
              </div>
            </details>
          )}
        </section>
      )}
      {guide && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Live input and DAW setup"
          >
            <header>
              <div>
                <span className="eyebrow">CONNECT YOUR STUDIO</span>
                <h2>Bring the master bus.</h2>
              </div>
              <button
                className="icon"
                aria-label="Close setup guide"
                onClick={() => setGuide(false)}
              >
                <X />
              </button>
            </header>
            <p>
              Select a virtual audio device carrying your DAW output. Start with
              the monitoring gain low.
            </p>
            <div className="live-controls">
              <select
                aria-label="Live audio input device"
                value={device}
                onChange={(e) => setDevice(e.target.value)}
              >
                <option value="">System default input</option>
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Audio input ${i + 1}`}
                  </option>
                ))}
              </select>
              <button onClick={() => void run(refresh)}>Refresh</button>
              <button
                className="primary"
                onClick={() =>
                  void run(async () => {
                    if (live) {
                      engine.stopLive();
                      setLive(false);
                      setStatus("Live input stopped");
                    } else await startLive();
                  })
                }
              >
                {live ? "Stop monitoring" : "Start monitoring"}
              </button>
            </div>
            <ol>
              <li>
                Install{" "}
                <a
                  href="https://existential.audio/blackhole/"
                  target="_blank"
                  rel="noreferrer"
                >
                  BlackHole 2ch
                </a>{" "}
                using its official installer.
              </li>
              <li>
                In Ableton: Settings → Audio → Output Device → BlackHole 2ch. In
                FL Studio: Options → Audio Settings → Device → BlackHole 2ch.
              </li>
              <li>
                Choose BlackHole 2ch above and allow browser input access.
              </li>
              <li>
                Set browser/system output to physical headphones in macOS Sound.
                Keep virtual input and physical output at the same sample rate
                in Audio MIDI Setup.
              </li>
              <li>
                Disable duplicate dry monitoring in the DAW. Never route this
                browser’s output back into BlackHole.
              </li>
            </ol>
            <p className="fine">
              Browser input is a device capture, not a direct DAW connection.
              Permissions require localhost or HTTPS. If denied, allow
              microphone access in browser site settings and macOS Privacy &
              Security. Device labels may appear only after granting access.
              Clean stereo depends on the browser and driver; actual settings
              are reported after connecting.
            </p>
            <p className="fine">
              Actual context: {engine.context?.sampleRate || "not started"} Hz ·
              output latency{" "}
              {engine.context?.outputLatency
                ? `${(engine.context.outputLatency * 1000).toFixed(1)} ms (browser reported)`
                : "unavailable"}{" "}
              · this excludes DAW and capture latency.
            </p>
          </section>
        </div>
      )}
    </main>
  );
}
export default App;
