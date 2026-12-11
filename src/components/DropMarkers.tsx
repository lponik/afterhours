import { useRef, useState } from "react";
import {
  regionsFor,
  normalizeRegions,
  type DropRegion,
} from "../production/drop-regions";
import type { Timeline } from "../production/music";
const label = (t: number) =>
  `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
export function DropMarkers({
  timeline,
  onChange,
}: {
  timeline: Timeline;
  onChange: (regions: DropRegion[]) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    region: DropRegion;
    mode: "move" | "start" | "end";
  } | null>(null);
  const [preview, setPreview] = useState<DropRegion | null>(null);
  const regions = regionsFor(timeline);
  const shifted = (x: number) => {
    const d = drag.current,
      width = rail.current?.getBoundingClientRect().width || 0;
    if (!d || !width) return null;
    const delta = ((x - d.x) / width) * timeline.duration;
    const r = d.region,
      index = regions.findIndex((v) => v.id === r.id),
      low = regions[index - 1]?.end ?? 0,
      high = regions[index + 1]?.start ?? timeline.duration;
    if (d.mode === "move") {
      const start = Math.max(
        low,
        Math.min(high - (r.end - r.start), r.start + delta),
      );
      return { ...r, start, end: start + r.end - r.start };
    }
    return d.mode === "start"
      ? { ...r, start: Math.max(low, Math.min(r.end - 0.25, r.start + delta)) }
      : { ...r, end: Math.min(high, Math.max(r.start + 0.25, r.end + delta)) };
  };
  const handlers = (region: DropRegion, mode: "move" | "start" | "end") => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      drag.current = { x: e.clientX, region, mode };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (drag.current) setPreview(shifted(e.clientX));
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      const next = shifted(e.clientX);
      drag.current = null;
      setPreview(null);
      if (next) onChange(regions.map((r) => (r.id === next.id ? next : r)));
    },
    onPointerCancel: () => {
      drag.current = null;
      setPreview(null);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      drag.current = { x: 0, region, mode };
      const width = rail.current?.getBoundingClientRect().width || 1;
      const next = shifted(
        ((e.key === "ArrowRight" ? 1 : -1) * width) / timeline.duration,
      );
      drag.current = null;
      if (next)
        onChange(
          normalizeRegions(
            regions.map((r) => (r.id === next.id ? next : r)),
            timeline.duration,
          ),
        );
    },
  });
  return (
    <div
      className="drop-marker-rail"
      ref={rail}
      aria-label="High-energy sections"
      title="Drag sections or their edges to edit. Double-click an empty area to add a section."
      onDoubleClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        const start = Math.max(
          0,
          Math.min(
            timeline.duration,
            ((e.clientX - bounds.left) / bounds.width) * timeline.duration,
          ),
        );
        if (regions.some((r) => start >= r.start && start < r.end)) return;
        const bpm = timeline.frames.find(
          (f) => f.time >= start && f.bpm && f.beatConfidence > 0.4,
        )?.bpm;
        const end = Math.min(
          timeline.duration,
          regions.find((r) => r.start > start)?.start ?? timeline.duration,
          start + (bpm ? (32 * 60) / bpm : 16),
        );
        onChange(
          normalizeRegions(
            [...regions, { id: `manual-${Date.now()}`, start, end }],
            timeline.duration,
          ),
        );
      }}
    >
      {regions.map((original) => {
        const r = preview?.id === original.id ? preview : original;
        return (
          <div
            key={r.id}
            className="drop-region"
            style={{
              left: `${(r.start / timeline.duration) * 100}%`,
              width: `${((r.end - r.start) / timeline.duration) * 100}%`,
            }}
          >
            <button
              className="drop-region-edge start"
              aria-label={`Resize high-energy start ${label(r.start)}`}
              {...handlers(original, "start")}
            />
            <button
              className="drop-region-body"
              title={`${label(r.start)}–${label(r.end)} · drag to move; drag edges to resize`}
              aria-label={`High energy ${label(r.start)} to ${label(r.end)}`}
              {...handlers(original, "move")}
            >
              DROP
            </button>
            <button
              className="drop-region-edge end"
              aria-label={`Resize high-energy end ${label(r.end)}`}
              {...handlers(original, "end")}
            />
            <button
              className="drop-marker-remove"
              title="Remove high-energy section"
              aria-label={`Remove high-energy section ${label(r.start)}`}
              onClick={() => onChange(regions.filter((v) => v.id !== r.id))}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
