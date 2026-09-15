import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { api } from "../lib/api";

interface Skill {
  name: string;
  uri: string;
}

export default function Skills() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [content, setContent] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSkill = useCallback(async (name: string) => {
    try {
      setSelected(name);
      setContent(await api.skill(name));
    } catch (err) {
      setError(String(err));
      setContent("");
    }
  }, []);

  useEffect(() => {
    api
      .skills()
      .then((r) => {
        setSkills(r.skills);
        if (r.skills.length) void loadSkill(r.skills[0].name);
      })
      .catch((err) => {
        setError(String(err));
        setSkills([]);
      })
      .finally(() => setLoading(false));
  }, [loadSkill]);

  return (
    <div className="flex gap-4 p-8" data-testid="skills-page">
      <div className="w-64 shrink-0 space-y-1">
        <h1 className="mb-2 text-xl font-bold">Skills</h1>
        <p className="mb-2 text-sm text-zinc-300">
          Skill documents the server exposes over MCP. Agents load these to
          learn the tool surface; the Chat page uses one as its base preprompt.
        </p>
        {loading && <p className="text-sm text-zinc-300">Loading.</p>}
        {skills.map((s) => (
          <button
            key={s.name}
            type="button"
            data-testid={`skill-${s.name}`}
            onClick={() => void loadSkill(s.name)}
            className={`block w-full rounded px-2 py-1.5 text-left text-sm ${
              selected === s.name
                ? "bg-zinc-800 text-amber-400"
                : "text-zinc-200 hover:bg-zinc-800/60"
            }`}
          >
            {s.name}
          </button>
        ))}
        {!loading && skills.length === 0 && (
          <p className="text-sm text-zinc-300" data-testid="skills-empty">
            No skills exposed.
          </p>
        )}
      </div>

      <div className="flex-1">
        {error && (
          <div
            data-testid="skills-error"
            className="mb-3 rounded border border-red-700/50 bg-red-950/40 p-3 text-sm text-red-200"
          >
            {error}
          </div>
        )}
        <article className="prose-invert max-h-[80vh] overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-200">
          <ReactMarkdown>{content}</ReactMarkdown>
        </article>
      </div>
    </div>
  );
}
