import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Parts from "./pages/Parts";
import Create from "./pages/Create";
import Export from "./pages/Export";
import Render from "./pages/Render";
import Library from "./pages/Library";
import Tools from "./pages/Tools";
import Skills from "./pages/Skills";
import Chat from "./pages/Chat";
import Settings from "./pages/Settings";
import Help from "./pages/Help";
import Logs from "./pages/Logs";

export default function App() {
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
        <Route path="/chat" element={<Chat />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/help" element={<Help />} />
        <Route path="/logs" element={<Logs />} />
      </Route>
    </Routes>
  );
}
