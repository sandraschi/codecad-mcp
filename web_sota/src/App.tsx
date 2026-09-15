import { useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import AppsHub from "./pages/AppsHub";
import Chat from "./pages/Chat";
import Create from "./pages/Create";
import Dashboard from "./pages/Dashboard";
import Export from "./pages/Export";
import Help from "./pages/Help";
import Inbox from "./pages/Inbox";
import Library from "./pages/Library";
import Logs from "./pages/Logs";
import Parts from "./pages/Parts";
import Render from "./pages/Render";
import Settings from "./pages/Settings";
import Skills from "./pages/Skills";
import Tools from "./pages/Tools";
import { probeLlm } from "./store/llm";

export default function App() {
  // Provider + GPU discovery once on mount (WEBAPP_SOTA_STANDARDS.md VI).
  useEffect(() => {
    void probeLlm();
  }, []);

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/parts" element={<Parts />} />
        <Route path="/create" element={<Create />} />
        <Route path="/export" element={<Export />} />
        <Route path="/render" element={<Render />} />
        <Route path="/library" element={<Library />} />
        <Route path="/tools" element={<Tools />} />
        <Route path="/skills" element={<Skills />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/apps" element={<AppsHub />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/help" element={<Help />} />
        <Route path="/logs" element={<Logs />} />
      </Route>
    </Routes>
  );
}
