import { create } from "zustand";
import { persist } from "zustand/middleware";
import { defaults, type Settings } from "../venues/terrace";
import {
  applyPreset,
  productionDefaults,
  type ProductionSettings,
  type PresetName,
} from "../production/presets";
interface Store {
  settings: Settings;
  position: string;
  quality: "low" | "medium" | "high";
  production: ProductionSettings;
  set: (s: Partial<Settings>) => void;
  select: (id: string) => void;
  graphics: (q: Store["quality"]) => void;
  produce: (s: Partial<ProductionSettings>) => void;
  preset: (name: PresetName) => void;
  reset: () => void;
}
export const useStore = create<Store>()(
  persist(
    (set) => ({
      settings: { ...defaults },
      position: "center",
      quality: "medium",
      production: { ...productionDefaults },
      set: (s) => set((v) => ({ settings: { ...v.settings, ...s } })),
      select: (position) => set({ position }),
      graphics: (quality) => set({ quality }),
      produce: (p) => set((v) => ({ production: { ...v.production, ...p } })),
      preset: (name) =>
        set((v) => ({ production: applyPreset(name, v.production) })),
      reset: () => set({ settings: { ...defaults }, position: "center" }),
    }),
    {
      name: "afterhours-production-v2",
      partialize: (s) => ({ production: s.production, quality: s.quality }),
      version: 3,
      migrate: (raw: unknown) => {
        const state = raw as {
          production?: ProductionSettings;
          quality?: "low" | "medium" | "high";
        };
        const aliases: Record<string, PresetName> = {
          "Underground Green": "Underground",
          "Warehouse Techno": "Underground",
          "Miami Terrace": "Terrace",
          "Festival Production": "Peak Time",
          "Minimal Deep House": "Liquid Sky",
          Cyber: "Geometry",
          Monochrome: "Underground",
          Custom: "Terrace",
        };
        const name = state.production?.preset || "Terrace";
        return {
          ...state,
          production: applyPreset(aliases[name] || name, {
            ...productionDefaults,
            ...state.production,
          }),
        };
      },
    },
  ),
);
