import { NavLink, Route, Routes } from "react-router-dom";
import ChatPage from "./pages/ChatPage";
import ImagesPage from "./pages/ImagesPage";
import SettingsPage from "./pages/SettingsPage";

const navItems = [
  { to: "/", label: "聊天" },
  { to: "/images", label: "绘图" },
  { to: "/settings", label: "设置" },
];

export default function App() {
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <p className="eyebrow">AI Interaction Tool</p>
        <h1>多模型交互台</h1>
        <p className="sidebar-copy">
          为聊天、绘图和后续桌面封装准备的统一前端。
        </p>
        <nav className="nav-list" aria-label="Primary">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                isActive ? "nav-link nav-link-active" : "nav-link"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="app-main">
        <header className="hero-card">
          <div>
            <p className="eyebrow">Unified AI Workspace</p>
            <h2>本地配置，多厂商切换，网页与桌面共享一套业务层。</h2>
          </div>
          <p className="hero-copy">
            当前版本通过本地 FastAPI 服务管理 API 设置，前端只负责交互与展示。
          </p>
        </header>

        <Routes>
          <Route path="/" element={<ChatPage />} />
          <Route path="/images" element={<ImagesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}
