import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type ChatMessage, streamChat } from "../lib/api";
import { useLLMStore } from "../store/llm";

const HISTORY_KEY = "codecad-chat-history";
const HISTORY_CAP = 100;

/** UI-only wrapper: stable keys for the message list. */
interface UiMessage extends ChatMessage {
  id: string;
}

let seq = 0;
const nextId = () => `m${++seq}`;

const PERSONALITIES: Record<string, string> = {
  Engineer:
    "You are a precise mechanical design engineer. Give exact dimensions, tolerances, and material reasoning. Prefer numbers over adjectives.",
  Machinist:
    "You are a CNC machinist. Flag manufacturability problems (tool reach, fixturing, minimum wall thickness) before anything else.",
  "CAD tutor":
    "You are a patient build123d tutor. Explain the geometry operation, then show the minimal working code snippet.",
  "Code reviewer":
    "You review build123d source for correctness and idiom. Point out non-manifold risk, missing `result`, and unsafe imports.",
  Custom: "",
};

const EXAMPLE_PROMPTS = [
  "A 60 mm x 40 mm mounting plate, 5 mm thick, with four M4 clearance holes 8 mm in from each corner.",
  "An ISO 4017 hex bolt, M10, 40 mm long.",
  "A 608 bearing seat: 22 mm outer bore, 8 mm shaft, 7 mm deep.",
  "A T-slot extrusion profile 20x20, 100 mm long, 6 mm slot.",
  "A 30 mm cube with 3 mm fillets on every edge.",
  "A 2 mm thick L-bracket, 60 mm arms, with two 4 mm holes per arm.",
];

function loadHistory(): UiMessage[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    return (JSON.parse(raw) as ChatMessage[]).map((m) => ({
      ...m,
      id: nextId(),
    }));
  } catch {
    return [];
  }
}

export default function Chat() {
  const [messages, setMessages] = useState<UiMessage[]>(loadHistory);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [personality, setPersonality] = useState("Engineer");
  const [customPersona, setCustomPersona] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [skill, setSkill] = useState<string>("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const store = useLLMStore();
  const providerDetected = store.detected.length > 0;

  // Skill-first: load the skill list on mount and use it as the base preprompt.
  useEffect(() => {
    api
      .skills()
      .then((r) => {
        const names = r.skills.map((s) => s.name);
        setSkills(names);
        if (names.length) setSkill(names[0]);
      })
      .catch(() => setSkills([]));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(messages.slice(-HISTORY_CAP)),
      );
    } catch {
      /* private mode */
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const systemPrompt = useMemo(() => {
    const persona =
      personality === "Custom" ? customPersona : PERSONALITIES[personality];
    const parts = [
      persona,
      "Parts are build123d Python source. The final object MUST be bound to `result`, in millimetres.",
      "Only build123d, math, and numpy may be imported.",
    ];
    if (skill) {
      parts.push(
        `Use the codecad-expert skill (${skill}) as your reference for the tool surface and workflow ordering.`,
      );
    }
    return parts.filter(Boolean).join("\n");
  }, [personality, customPersona, skill]);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return;
      setError(null);
      setInput("");
      const next: UiMessage[] = [
        ...messages,
        {
          id: nextId(),
          role: "user",
          content: trimmed,
          ts: new Date().toISOString(),
        },
      ];
      setMessages([...next, { id: nextId(), role: "assistant", content: "" }]);
      setBusy(true);

      const payload: ChatMessage[] = [
        { role: "system", content: systemPrompt },
        ...next.map(({ role, content }) => ({ role, content })),
      ];
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        await streamChat(payload, {
          provider: store.provider,
          model: store.model,
          signal: controller.signal,
          onDelta: (delta) => {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = {
                ...last,
                content: last.content + delta,
              };
              return copy;
            });
          },
        });
      } catch (err) {
        // Streaming may be unavailable (e.g. non-SSE provider) - fall back once.
        try {
          const r = await api.chat(payload, store.provider, store.model);
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = {
              ...last,
              role: "assistant",
              content: r.content ?? r.error ?? "no response",
            };
            return copy;
          });
          if (!r.success) setError(r.error ?? "chat failed");
        } catch (fallbackErr) {
          setError(String(fallbackErr ?? err));
          setMessages((prev) => {
            const copy = [...prev];
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = {
              ...last,
              role: "assistant",
              content: "Request failed - see the error banner.",
            };
            return copy;
          });
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [busy, messages, store.provider, store.model, systemPrompt],
  );

  const clear = () => {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      /* private mode */
    }
  };

  const exportChat = () => {
    const text = messages.map((m) => `[${m.role}] ${m.content}`).join("\n\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `codecad-chat-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const empty = messages.length === 0;

  return (
    <div className="flex h-full flex-col p-8" data-testid="chat-page">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Chat</h1>
        <select
          data-testid="personality-select"
          value={personality}
          onChange={(e) => setPersonality(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-sm text-zinc-100"
        >
          {Object.keys(PERSONALITIES).map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          data-testid="chat-skill-select"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-sm text-zinc-100"
        >
          {skills.length === 0 && <option value="">no skills</option>}
          {skills.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span
          data-testid="chat-status-dot"
          className="flex items-center gap-1 text-sm text-zinc-300"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              !store.probed
                ? "bg-zinc-500 animate-pulse"
                : providerDetected
                  ? "bg-green-500"
                  : "bg-amber-500"
            }`}
          />
          {!store.probed
            ? "probing"
            : providerDetected
              ? `${store.provider} ready`
              : "no local LLM"}
        </span>
      </div>

      {personality === "Custom" && (
        <input
          data-testid="chat-custom-persona"
          value={customPersona}
          onChange={(e) => setCustomPersona(e.target.value)}
          placeholder="Describe the persona to use as the system prompt"
          className="mb-3 rounded border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100"
        />
      )}

      {!providerDetected && store.probed && (
        <div
          data-testid="chat-llm-onboarding"
          className="mb-3 rounded border border-amber-600/40 bg-amber-950/30 p-3 text-sm text-amber-200"
        >
          No local LLM detected. Start Ollama (`ollama serve`) or open{" "}
          <a href="/settings" className="underline">
            Settings
          </a>{" "}
          to configure a provider.
        </div>
      )}

      {error && (
        <div
          data-testid="chat-error"
          className="mb-3 flex items-center justify-between rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded bg-red-900/60 px-2 py-0.5 hover:bg-red-800"
          >
            Dismiss
          </button>
        </div>
      )}

      <div
        className="flex-1 space-y-3 overflow-y-auto"
        data-testid="chat-messages"
      >
        {empty && (
          <div className="space-y-3" data-testid="chat-empty-state">
            <p className="text-sm text-zinc-300">
              Ask about part design, or start from an example. Every part is
              build123d source you can compile and export to STEP.
            </p>
            <div className="flex flex-wrap gap-2" data-testid="example-prompts">
              {EXAMPLE_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  data-testid="example-prompt"
                  onClick={() => send(p)}
                  className="rounded border border-zinc-700 bg-zinc-800/60 px-3 py-1.5 text-left text-sm text-zinc-200 hover:bg-zinc-700"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            data-testid={`chat-message-${m.role}`}
            className={`max-w-[80%] whitespace-pre-wrap rounded-lg p-3 text-sm ${
              m.role === "user"
                ? "ml-auto bg-amber-500/20 text-zinc-100"
                : "bg-zinc-800 text-zinc-100"
            }`}
          >
            {m.content ||
              (busy && m.id === messages[messages.length - 1]?.id
                ? "Thinking."
                : "")}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="mt-4 flex gap-2" data-testid="chat-controls">
        <input
          data-testid="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          placeholder={`Ask a CAD question (model: ${store.model})`}
          className="flex-1 rounded border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-400"
        />
        <button
          type="button"
          data-testid="chat-send"
          onClick={() => send(input)}
          disabled={busy || !input.trim()}
          className="rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {busy ? "Streaming." : "Send"}
        </button>
        <button
          type="button"
          data-testid="chat-export"
          onClick={exportChat}
          disabled={empty}
          className="rounded bg-zinc-800 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
        >
          Export
        </button>
        <button
          type="button"
          data-testid="chat-clear"
          onClick={clear}
          disabled={empty}
          className="rounded bg-zinc-800 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
