import { useEffect, useMemo, useRef, useState } from "react";
import { engine } from "../audio/engine";
import { db, response } from "../simulation/model";
import { venue } from "../venues/terrace";
import { useStore } from "../state/store";
function Spectrum() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [averaging, setAveraging] = useState(0.8);
  useEffect(() => {
    let frame = 0;
    const a = new Float32Array(2048),
      b = new Float32Array(2048);
    const draw = () => {
      const canvas = ref.current,
        ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        ctx.clearRect(0, 0, 800, 180);
        ctx.strokeStyle = "#27362e";
        ctx.lineWidth = 1;
        for (let y = 0; y <= 180; y += 45) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(800, y);
          ctx.stroke();
        }
        if (engine.context) {
          engine.inputAnalyser.smoothingTimeConstant =
            engine.outputAnalyser.smoothingTimeConstant = averaging;
          engine.inputAnalyser.getFloatFrequencyData(a);
          engine.outputAnalyser.getFloatFrequencyData(b);
          [a, b].forEach((data, n) => {
            ctx.strokeStyle = n ? "#c2eea3" : "#7b8dca";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (let x = 0; x < 800; x++) {
              const f = 20 * 1000 ** (x / 800),
                bin = Math.min(
                  2047,
                  Math.round((f * 4096) / engine.context!.sampleRate),
                );
              let sum = 0;
              for (
                let j = Math.max(0, bin - 1);
                j <= Math.min(2047, bin + 1);
                j++
              )
                sum += 10 ** (data[j] / 10);
              const v = 10 * Math.log10(Math.max(1e-12, sum / 3));
              const y = ((0 - v) / 100) * 180;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          });
        }
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [averaging]);
  return (
    <>
      <div className="chart-legend">
        <span className="violet">Input</span>
        <span className="green">Output after monitoring gain</span>
        <label>
          Average{" "}
          <select
            value={averaging}
            onChange={(e) => setAveraging(+e.target.value)}
          >
            <option value={0.4}>Fast</option>
            <option value={0.8}>Medium</option>
            <option value={0.95}>Slow</option>
          </select>
        </label>
      </div>
      <canvas ref={ref} width={800} height={180} className="plot" />
      <div className="axis">
        <span>20 Hz</span>
        <span>100</span>
        <span>1k</span>
        <span>20k · 0 to −100 dBFS</span>
      </div>
    </>
  );
}
function Transfer() {
  const settings = useStore((s) => s.settings),
    id = useStore((s) => s.position);
  const [lf, setLf] = useState(true),
    [phase, setPhase] = useState(false),
    [compare, setCompare] = useState(""),
    [cursor, setCursor] = useState(80);
  const point = venue.positions.find((p) => p.id === id)!.point;
  const max = lf ? 250 : 20000,
    fs = engine.context?.sampleRate || 48000;
  const traces = useMemo(
    () =>
      [
        point,
        ...(compare
          ? [venue.positions.find((p) => p.id === compare)!.point]
          : []),
      ].map((p) =>
        Array.from({ length: 300 }, (_, i) => {
          const f = 20 * (max / 20) ** (i / 299),
            h = response(p, settings, f, fs);
          return [
            (i / 299) * 800,
            phase
              ? 90 - (Math.atan2(h.im, h.re) / Math.PI) * 80
              : ((6 - db(Math.hypot(h.re, h.im))) / 60) * 180,
          ];
        }),
      ),
    [point, compare, settings, max, phase, fs],
  );
  const h = response(point, settings, cursor, fs);
  return (
    <>
      <div className="chart-legend">
        <button onClick={() => setLf(!lf)} className={lf ? "selected" : ""}>
          20–250 Hz
        </button>
        <button onClick={() => setPhase(!phase)}>
          {phase ? "Wrapped phase" : "Magnitude · dB"}
        </button>
        <select
          aria-label="Compare position"
          value={compare}
          onChange={(e) => setCompare(e.target.value)}
        >
          <option value="">Compare position</option>
          {venue.positions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <svg
        className="plot"
        viewBox="0 0 800 180"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setCursor(20 * (max / 20) ** ((e.clientX - r.left) / r.width));
        }}
      >
        {[0, 45, 90, 135, 180].map((y) => (
          <line key={y} x1="0" x2="800" y1={y} y2={y} stroke="#27362e" />
        ))}
        {traces.map((points, i) => (
          <polyline
            key={i}
            points={points.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke={i ? "#9b89c4" : "#c2eea3"}
            strokeWidth="1.5"
          />
        ))}
        <line
          x1={(Math.log(cursor / 20) / Math.log(max / 20)) * 800}
          x2={(Math.log(cursor / 20) / Math.log(max / 20)) * 800}
          y1="0"
          y2="180"
          stroke="#819184"
          strokeDasharray="4 4"
        />
      </svg>
      <div className="axis">
        <span>20 Hz</span>
        <span>
          {Math.round(cursor)} Hz · {db(Math.hypot(h.re, h.im)).toFixed(1)} dB ·{" "}
          {((Math.atan2(h.im, h.re) * 180) / Math.PI).toFixed(0)}°
        </span>
        <span>{max} Hz</span>
      </div>
      <p className="fine">
        Modeled coherent mono PA + first-order boundaries, pre-HRTF.{" "}
        {phase
          ? "Wrapped phase includes propagation delay."
          : "Scale +6 to −54 dB re 1 m source."}{" "}
        Late diffuse tail and headphone response excluded.
        {settings.drive > 0
          ? " Drive is nonlinear: this linear prediction does not include harmonics."
          : ""}
      </p>
    </>
  );
}
export function FloorPlan({ large = false }: { large?: boolean }) {
  const settings = useStore((s) => s.settings),
    select = useStore((s) => s.select),
    id = useStore((s) => s.position);
  const [frequency, setFrequency] = useState(60),
    [values, setValues] = useState<number[]>([]),
    [busy, setBusy] = useState(false);
  const worker = useRef<Worker | null>(null),
    revision = useRef(0);
  useEffect(() => {
    worker.current = new Worker(
      new URL("../workers/acoustics.ts", import.meta.url),
      { type: "module" },
    );
    worker.current.onmessage = (e) => {
      if (e.data.id === revision.current) {
        setValues(e.data.values);
        setBusy(false);
      }
    };
    return () => worker.current?.terminate();
  }, []);
  useEffect(() => {
    setBusy(true);
    const id = ++revision.current;
    const timer = setTimeout(
      () =>
        worker.current?.postMessage({
          settings,
          frequency,
          id,
          sampleRate: engine.context?.sampleRate || 48000,
        }),
      100,
    );
    return () => clearTimeout(timer);
  }, [settings, frequency]);
  return (
    <div className={large ? "map large" : "map"}>
      {large && (
        <div className="chart-legend">
          <span>Coherent pressure · relative dB</span>
          <select
            aria-label="Coverage frequency"
            value={frequency}
            onChange={(e) => setFrequency(+e.target.value)}
          >
            {[40, 60, 80, 100, 125, 250, 1000, 0].map((f) => (
              <option key={f} value={f}>
                {f ? `${f} Hz` : "Broadband"}
              </option>
            ))}
          </select>
          <span>{busy ? "Calculating…" : ""}</span>
        </div>
      )}
      <svg
        viewBox="0 0 240 300"
        role="img"
        aria-label="Interactive venue floor plan"
      >
        <rect
          x="16"
          y="10"
          width="208"
          height="278"
          fill="#19251e"
          stroke="#485b4c"
        />
        {large &&
          values.map((v, i) => {
            const t = Math.max(0, Math.min(1, (v + 35) / 35));
            return (
              <rect
                key={i}
                x={22 + (i % 28) * 7}
                y={65 + Math.floor(i / 28) * 5.2}
                width="7.2"
                height="5.4"
                fill={`hsl(${235 - t * 210} 55% ${22 + t * 32}%)`}
              />
            );
          })}
        <rect x="65" y="22" width="110" height="22" fill="#394d3c" />
        <text x="120" y="37" textAnchor="middle" fill="#bdc9bf" fontSize="10">
          DJ BOOTH
        </text>
        {venue.speakers
          .filter((s) => s.enabled)
          .map((s) => (
            <rect
              key={s.id}
              x={120 + s.position[0] * 11 - 4}
              y={150 + s.position[2] * 9 - 4}
              width={s.type === "sub" ? 7 : 11}
              height="8"
              fill="#8fa58a"
            />
          ))}
        {venue.positions.map((p, i) => (
          <g
            key={p.id}
            role="button"
            tabIndex={0}
            aria-label={`Floor plan ${p.name}`}
            onClick={() => select(p.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") select(p.id);
            }}
            className="map-marker"
          >
            <circle
              cx={120 + p.point[0] * 11}
              cy={150 + p.point[2] * 9}
              r={id === p.id ? 10 : 7}
              fill={id === p.id ? "#c2eea3" : "#18251b"}
              stroke="#c2eea3"
            />
            <text
              x={120 + p.point[0] * 11}
              y={154 + p.point[2] * 9}
              textAnchor="middle"
              fontSize="9"
              fill={id === p.id ? "#152219" : "#c2eea3"}
            >
              {i + 1}
            </text>
          </g>
        ))}
        <text x="120" y="282" textAnchor="middle" fill="#829486" fontSize="9">
          OPEN REAR BOUNDARY
        </text>
      </svg>
      {large && (
        <>
          <div className="heat-scale" />
          <div className="axis">
            <span>−35 dB</span>
            <span>−17.5</span>
            <span>0 dB</span>
          </div>
          <p className="fine">
            Relative to a unit source at 1 m; no calibrated SPL. Broadband
            assumes uncorrelated L/R, coherent mono subs. Stereo sub mode is a
            coherent mono probe.
          </p>
        </>
      )}
    </div>
  );
}
export function Analysis() {
  const [tab, setTab] = useState("transfer");
  return (
    <section className="analysis">
      <header>
        <div>
          <span className="eyebrow">MEASURE THE ROOM</span>
          <h2>Acoustic workspace</h2>
        </div>
        <nav>
          {["transfer", "spectrum", "coverage"].map((t) => (
            <button
              className={tab === t ? "selected" : ""}
              key={t}
              onClick={() => setTab(t)}
            >
              {t === "transfer"
                ? "Transfer & phase"
                : t === "spectrum"
                  ? "Live spectrum"
                  : "Coverage map"}
            </button>
          ))}
        </nav>
      </header>
      {tab === "transfer" ? (
        <Transfer />
      ) : tab === "spectrum" ? (
        <Spectrum />
      ) : (
        <FloorPlan large />
      )}
    </section>
  );
}
