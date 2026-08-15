import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { api } from "../lib/api";

export default function Skills() {
  const [skills, setSkills] = useState<{ name: string; uri: string }[]>([]);
  const [content, setContent] = useState<string>("");

  useEffect(() => {
    api.skills().then((r) => {
      setSkills(r.skills);
      if (r.skills.length) select(r.skills[0].name);
    }).catch(() => setSkills([]));
  }, []);

  const select = (name: string) => {
    api.skill(name).then(setContent).catch(() => setContent("(not found)"));
  };

  return (
    <div className="flex gap-4 p-8" data-testid="skills-page">
      <div className="w-56 shrink-0 space-y-1">
        <h1 className="mb-2 text-xl font-bold">Skills</h1>
        {skills.map((s) => (
          <button
            key={s.name}
            data-testid={`skill-${s.name}`}
            onClick={() => select(s.name.split("/")[0])}
            className="block w-full rounded px-2 py-1.5 text-left text-xs text-zinc-400 hover:bg-zinc-800/60"
          >
            {s.name}
          </button>
        ))}
      </div>
      <article className="prose-invert flex-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-4 text-sm text-zinc-300">
        <ReactMarkdown>{content}</ReactMarkdown>
      </article>
    </div>
  );
}
