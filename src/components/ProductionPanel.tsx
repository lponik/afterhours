import { useStore } from "../state/store";
import { presetNames, type PresetName } from "../production/presets";
export function ProductionPanel() {
  const p = useStore((s) => s.production),
    preset = useStore((s) => s.preset),
    produce = useStore((s) => s.produce);
  return (
    <aside className="production-panel" aria-label="Production settings">
      <div className="panel-heading">
        <span>THE SHOW</span>
        <small>Preferences saved locally</small>
      </div>
      <label className="field">
        Production preset
        <select
          aria-label="Production preset"
          value={
            presetNames.includes(p.preset as (typeof presetNames)[number])
              ? p.preset
              : "Terrace"
          }
          onChange={(e) => preset(e.target.value as PresetName)}
        >
          {presetNames.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={p.reducedFlash}
          onChange={(e) => produce({ reducedFlash: e.target.checked })}
        />
        Reduced flashing
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={p.strobe}
          onChange={(e) => produce({ strobe: e.target.checked })}
        />
        Enable rhythmic accents
      </label>
    </aside>
  );
}
