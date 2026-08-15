import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  Box,
  Boxes,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileOutput,
  HelpCircle,
  Image,
  Logs,
  MessageSquare,
  Settings,
  Wrench,
} from "lucide-react";
import { api } from "../lib/api";

const NAV = [
  { to: "/", label: "Dashboard", icon: Box, end: true },
  { to: "/parts", label: "Parts", icon: Boxes },
  { to: "/create", label: "Create", icon: Box },
  { to: "/export", label: "Export", icon: FileOutput },
  { to: "/render", label: "Render", icon: Image },
  { to: "/library", label: "Library", icon: BookOpen },
  { to: "/tools", label: "Tools", icon: Wrench },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/help", label: "Help", icon: HelpCircle },
  { to: "/logs", label: "Logs", icon: Logs },
];

export function BackendDot() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () =>
      api
        .health()
        .then((h: { status: string }) => setOk(h.status === "ok"))
        .catch(() => setOk(false));
    check();
    const t = setInterval(check, 10_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex items-center gap-2 text-xs text-zinc-400" data-testid="backend-dot">
      <span
        className={`h-2 w-2 rounded-full ${ok === null ? "bg-zinc-500 animate-pulse" : ok ? "bg-green-500" : "bg-red-500"}`}
      />
      <span>{ok === null ? "Connecting..." : ok ? "Connected" : "Offline"}</span>
    </div>
  );
}

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="flex h-screen overflow-hidden bg-zinc-950 text-zinc-100">
      <aside
        className={`flex flex-col border-r border-zinc-800 bg-zinc-900/60 backdrop-blur transition-all ${collapsed ? "w-14" : "w-52"}`}
      >
        <div className="flex items-center justify-between px-3 py-3">
          {!collapsed && (
            <div className="flex items-center gap-2">
              <Box className="h-5 w-5 text-amber-500" />
              <span className="font-semibold">CodeCAD</span>
            </div>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded p-1 text-zinc-400 hover:text-white"
            aria-label="Toggle sidebar"
            data-testid="sidebar-toggle"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
        <nav className="flex-1 space-y-1 px-2">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={label}
              data-testid={`nav-${label.toLowerCase()}`}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded px-2 py-1.5 text-sm ${
                  isActive ? "bg-zinc-800 text-amber-400" : "text-zinc-400 hover:bg-zinc-800/60 hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-zinc-800 p-3">
          <BackendDot />
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
