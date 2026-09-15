import {
  BookOpen,
  Box,
  Boxes,
  ChevronLeft,
  ChevronRight,
  FileOutput,
  Grid3x3,
  HelpCircle,
  Image,
  Inbox,
  Logs,
  MessageSquare,
  Settings,
  Wrench,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api } from "../lib/api";

const NAV = [
  { to: "/", label: "Dashboard", icon: Box, end: true },
  { to: "/parts", label: "Parts", icon: Boxes },
  { to: "/create", label: "Create", icon: Box },
  { to: "/export", label: "Export", icon: FileOutput },
  { to: "/render", label: "Render", icon: Image },
  { to: "/library", label: "Library", icon: BookOpen },
  { to: "/tools", label: "Tools", icon: Wrench },
  { to: "/skills", label: "Skills", icon: BookOpen },
  { to: "/inbox", label: "Inbox", icon: Inbox },
  { to: "/apps", label: "Apps Hub", icon: Grid3x3 },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/help", label: "Help", icon: HelpCircle },
  { to: "/logs", label: "Logs", icon: Logs },
];

const ZOOM_LEVELS = [0.5, 0.6, 0.7, 0.8, 1.0, 1.25, 1.5, 2.0, 3.0];
const ZOOM_KEY = "tauri-zoom";

/** Ctrl+Scroll zoom with Ctrl+0 reset, persisted to localStorage. */
function useZoom() {
  const [zoom, setZoom] = useState(() => {
    const raw = Number.parseFloat(localStorage.getItem(ZOOM_KEY) ?? "1");
    return Number.isFinite(raw) && raw > 0 ? raw : 1;
  });

  const apply = useCallback((next: number) => {
    setZoom(next);
    try {
      localStorage.setItem(ZOOM_KEY, String(next));
    } catch {
      /* private mode */
    }
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    el.style.zoom = String(zoom);
    return () => {
      el.style.zoom = "";
    };
  }, [zoom]);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const idx = ZOOM_LEVELS.indexOf(zoom);
      const base = idx === -1 ? ZOOM_LEVELS.indexOf(1) : idx;
      const next =
        e.deltaY < 0
          ? ZOOM_LEVELS[Math.min(base + 1, ZOOM_LEVELS.length - 1)]
          : ZOOM_LEVELS[Math.max(base - 1, 0)];
      apply(next);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "0") {
        e.preventDefault();
        apply(1);
      }
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
    };
  }, [zoom, apply]);

  return { zoom, apply };
}

/** Health dot: exponential backoff (1/2/4/8/16s), then steady 30s. */
function BackendDot() {
  const [ok, setOk] = useState<boolean | null>(null);
  const timer = useRef<number | null>(null);
  const delay = useRef(1000);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const h = await api.health();
        if (cancelled) return;
        setOk(h.status === "ok");
        delay.current = 1000;
      } catch {
        if (cancelled) return;
        setOk(false);
        delay.current = Math.min(delay.current * 2, 16000);
      }
      if (!cancelled) {
        timer.current = window.setTimeout(check, delay.current);
      }
    };

    void check();
    return () => {
      cancelled = true;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <div
      className="flex items-center gap-2 text-sm text-zinc-300"
      data-testid="backend-dot"
    >
      <span
        className={`h-2 w-2 rounded-full ${
          ok === null
            ? "bg-zinc-500 animate-pulse"
            : ok
              ? "bg-green-500"
              : "bg-red-500"
        }`}
      />
      <span>
        {ok === null ? "Connecting..." : ok ? "Connected" : "Offline"}
      </span>
    </div>
  );
}

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const { zoom, apply } = useZoom();

  // Ctrl+L logs, Ctrl+H help, Ctrl+K focus search / dashboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return;
      if (e.key === "l") {
        e.preventDefault();
        navigate("/logs");
      } else if (e.key === "h") {
        e.preventDefault();
        navigate("/help");
      } else if (e.key === "k") {
        e.preventDefault();
        const el = document.querySelector<HTMLInputElement>(
          "[data-search-input]",
        );
        if (el) el.focus();
        else navigate("/parts");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-950 text-zinc-100">
      <aside
        className={`flex flex-col border-r border-zinc-800 bg-zinc-900/60 backdrop-blur transition-all ${
          collapsed ? "w-14" : "w-56"
        }`}
      >
        <div className="flex items-center justify-between px-3 py-3">
          {!collapsed && (
            <div className="flex items-center gap-2">
              <Box className="h-5 w-5 text-amber-500" />
              <span className="font-semibold">CodeCAD</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded p-1 text-zinc-300 hover:text-white"
            aria-label="Toggle sidebar"
            data-testid="sidebar-toggle"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={label}
              data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded px-2 py-1.5 text-sm ${
                  isActive
                    ? "bg-zinc-800 text-amber-400"
                    : "text-zinc-300 hover:bg-zinc-800/60 hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-2 border-t border-zinc-800 p-3">
          <BackendDot />
          {!collapsed && (
            <div className="flex items-center justify-between text-sm text-zinc-300">
              <span data-testid="zoom-indicator">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => apply(1)}
                className="rounded bg-zinc-800 px-2 py-0.5 hover:bg-zinc-700"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
