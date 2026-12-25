import { create } from "zustand";
import { api } from "../lib/tauri";
import type { Settings } from "../lib/types";

interface SettingsState {
  settings: Settings;
  loaded: boolean;
  load: () => Promise<void>;
  save: (s: Settings) => Promise<void>;
}

const defaults: Settings = {
  env_path: "",
  output_rows_limit: 500,
  theme: "system",
};

export const useSettings = create<SettingsState>((set) => ({
  settings: defaults,
  loaded: false,
  load: async () => {
    const s = await api.getSettings();
    set({ settings: s, loaded: true });
  },
  save: async (s) => {
    await api.saveSettings(s);
    set({ settings: s });
  },
}));
