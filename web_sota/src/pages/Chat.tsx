import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { useLLMStore } from "../store/llm";

interface Msg {
  role: "user" | "assistant";
  content: string;
  ts?: string;
}

export default function Chat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const store = useLLMStore();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("codecad-chat-history");
      if (saved) setMessages(JSON.parse(saved));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("codecad-chat-history", JSON.stringify(messages.slice(-100)));
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: text, ts: new Date().toISOString() }];
    setMessages(next);
    setInput("");
    setBusy(true);
    const history = next.map(({ role, content }) => ({ role, content }));
    const r = await api.chat(history);
    setMessages([...next, { role: "assistant", content: r.content ?? r.error ?? "no response" }]);
    setBusy(false);
  };

  return (
    <div className="flex h-full flex-col p-8" data-testid="chat-page">
      <h1 className="mb-4 text-xl font-bold">Chat</h1>
      <div className="flex-1 space-y-3 overflow-y-auto" data-testid="chat-messages">
        {messages.map((m, i) => (
          <div key={i} className={`max-w-[80%] rounded-lg p-3 text-sm ${m.role === "user" ? "ml-auto bg-amber-500/20" : "bg-zinc-800"}`}>
            {m.content}
          </div>
        ))}
        {busy && <div className="text-sm text-zinc-500">Thinking…</div>}
        <div ref={bottomRef} />
      </div>
      <div className="mt-4 flex gap-2" data-testid="chat-controls">
        <input
          data-testid="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder={"Ask a CAD question… (model: " + store.model + ")"}
          className="flex-1 rounded border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100"
        />
        <button
          data-testid="chat-send"
          onClick={send}
          disabled={busy}
          className="rounded bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          Send
        </button>
        <button
          data-testid="chat-clear"
          onClick={() => { setMessages([]); localStorage.removeItem("codecad-chat-history"); }}
          disabled={!messages.length}
          className="rounded bg-zinc-800 px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-700 disabled:opacity-40"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
