import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api } from "../lib/api";

const PROVIDER_KEY = "llm_provider";
const MODEL_KEY = "llm_model";

export interface ProviderInfo {
  id: string;
  label: string;
  kind: "local" | "cloud";
  base_url: string;
  needs_key: boolean;
  key_env: string | null;
  configured: boolean;
  detected: boolean;
}

export interface LLMState {
  /** Active provider id (persisted to localStorage `llm_provider`). */
  provider: string;
  /** Active model id (persisted to localStorage `llm_model`). */
  model: string;
  baseUrl: string;
  /** Provider registry from GET /api/llm/providers. */
  providers: ProviderInfo[];
  /** Ids of providers currently reachable/configured. */
  detected: string[];
  gpuDetected: boolean;
  gpuVendor: string | null;
  /** null = not probed yet; used for the "probing" state in the UI. */
  probed: boolean;
  setProvider: (p: string) => void;
  setModel: (m: string) => void;
  setProviders: (p: ProviderInfo[]) => void;
  setDetected: (d: string[]) => void;
  setGpu: (detected: boolean, vendor: string | null) => void;
  setProbed: (v: boolean) => void;
}

function readStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export const useLLMStore = create<LLMState>()(
  persist(
    (set) => ({
      provider: readStored(PROVIDER_KEY, "ollama"),
      model: readStored(MODEL_KEY, "muse-glimmer-131k:latest"),
      baseUrl: "http://127.0.0.1:11434",
      providers: [],
      detected: [],
      gpuDetected: false,
      gpuVendor: null,
      probed: false,
      setProvider: (p) => {
        try {
          localStorage.setItem(PROVIDER_KEY, p);
        } catch {
          /* private mode */
        }
        set({ provider: p });
      },
      setModel: (m) => {
        try {
          localStorage.setItem(MODEL_KEY, m);
        } catch {
          /* private mode */
        }
        set({ model: m });
      },
      setProviders: (providers) => set({ providers }),
      setDetected: (detected) => set({ detected }),
      setGpu: (gpuDetected, gpuVendor) => set({ gpuDetected, gpuVendor }),
      setProbed: (probed) => set({ probed }),
    }),
    { name: "codecad-llm" },
  ),
);

/** Probe providers + GPU once on app mount (WEBAPP_SOTA_STANDARDS.md VI). */
export async function probeLlm(): Promise<void> {
  const store = useLLMStore.getState();
  try {
    const d = await api.discover();
    store.setProviders(d.providers);
    store.setDetected(d.detected);
    store.setGpu(d.gpu_hint?.detected ?? false, d.gpu_hint?.vendor ?? null);
    const local = d.local_detected[0];
    if (local && !d.detected.includes(store.provider)) store.setProvider(local);
  } catch {
    store.setProviders([]);
    store.setDetected([]);
  } finally {
    store.setProbed(true);
  }
}
