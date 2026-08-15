import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface LLMState {
  provider: string;
  model: string;
  baseUrl: string;
  detected: string[];
  setProvider: (p: string) => void;
  setModel: (m: string) => void;
  setDetected: (d: string[]) => void;
}

export const useLLMStore = create<LLMState>()(
  persist(
    (set) => ({
      provider: "ollama",
      model: "muse-glimmer-131k:latest",
      baseUrl: "http://127.0.0.1:11434/v1",
      detected: [],
      setProvider: (p) => set({ provider: p }),
      setModel: (m) => set({ model: m }),
      setDetected: (d) => set({ detected: d }),
    }),
    { name: "codecad-llm" },
  ),
);
