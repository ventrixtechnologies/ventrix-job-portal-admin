import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import "./Admin.css";
import {
  DEMO, api, clearSession, getToken, setUnauthorizedHandler
} from "./adminApi.js";
import AdminLogin from "./AdminLogin.jsx";
import { WEBSITE_URL } from "./config.js";
import { AdminUIProvider, c, initials } from "./ui.jsx";
import {
  DashboardView, UsersView, JobsView, InterviewsView, ApplicationsView, SettingsView
} from "./views.jsx";

const PAGES = [
  { path: "dashboard", icon: "▤", name: "Dashboard", title: "Admin dashboard",
    sub: "Track users, jobs, interviews, applications, and hiring results." },
  { path: "users", icon: "◉", name: "Users", title: "Users", sub: "Manage job seekers and employers." },
  { path: "jobs", icon: "⌕", name: "Jobs", title: "Jobs", sub: "Edit, close, reopen, or remove job listings." },
  { path: "interviews", icon: "◉", name: "Interviews", title: "Interviews",
    sub: "Schedule interviews and track completed and cancelled ones." },
  { path: "applications", icon: "▤", name: "Applications", title: "Applications",
    sub: "See every application and update its hiring status." },
  { path: "settings", icon: "⚙", name: "Settings", title: "Settings", sub: "Manage your admin account and security." }
];

function Logo() {
  return (
    <div className={c("logo-tile")}>
      <img
        src="/logo.jpeg" alt="VentrixCarros logo"
        onError={(e) => {
          e.currentTarget.style.display = "none";
          e.currentTarget.nextElementSibling.style.display = "block";
        }}
      />
      <span className={c("logo-fallback")}>VentrixCarros</span>
    </div>
  );
}

function AdminShell({ user, onLogout }) {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const page = PAGES.find((p) => pathname === `/${p.path}`) || PAGES[0];

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => { document.title = `${page.title} | VentrixCarros Admin`; }, [page]);

  return (
    <div className={c("admin-layout")}>
      <aside className={c(menuOpen ? "sidebar open" : "sidebar")}>
        <Link to="/dashboard" className={c("sidebar-logo")} aria-label="Dashboard"><Logo /></Link>
        <ul className={c("sidebar-menu")}>
          {PAGES.map((p) => (
            <li key={p.path}>
              <NavLink
                to={`/${p.path}`}
                className={({ isActive }) => c(isActive ? "sidebar-link active" : "sidebar-link")}
              >
                <span className={c("sidebar-icon")}>{p.icon}</span>{p.name}
              </NavLink>
            </li>
          ))}
          <li className={c("menu-gap")}>
            <a href={WEBSITE_URL} className={c("sidebar-link")} target="_blank" rel="noreferrer">
              <span className={c("sidebar-icon")}>↗</span>View website
            </a>
          </li>
          <li>
            <button type="button" className={c("sidebar-link")} onClick={onLogout}>
              <span className={c("sidebar-icon")}>⏻</span>Log out
            </button>
          </li>
        </ul>
      </aside>
      {menuOpen && <div className={c("backdrop")} onClick={() => setMenuOpen(false)} />}

      <main className={c("admin-main")}>
        <header className={c("admin-header")}>
          <div className={c("header-left")}>
            <button className={c("menu-btn")} type="button" aria-label="Open menu" onClick={() => setMenuOpen(true)}>☰</button>
            <div>
              <h1>{page.title}</h1>
              <p>{page.sub}</p>
            </div>
          </div>
          <div className={c("admin-user")}>
            <div className={c("admin-avatar")}>{initials(user.name || user.email)}</div>
            <div>
              <strong>{user.name || "Admin"}</strong>
              <small>{user.email}</small>
            </div>
          </div>
        </header>

        {DEMO && (
          <div className={c("demo-bar")}>
            Demo mode: sample data only, kept in this browser tab. Nothing is saved to any database.
          </div>
        )}

        <Routes>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DashboardView />} />
          <Route path="users" element={<UsersView />} />
          <Route path="jobs" element={<JobsView />} />
          <Route path="interviews" element={<InterviewsView />} />
          <Route path="applications" element={<ApplicationsView />} />
          <Route path="settings" element={<SettingsView user={user} onLogout={onLogout} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function Admin() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(getToken()));

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  // Keep admin pages out of search results.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    // The admin layout is full-bleed; the browser's default body margin would add a gap.
    const previousMargin = document.body.style.margin;
    document.body.style.margin = "0";
    return () => {
      meta.remove();
      document.body.style.margin = previousMargin;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  // Returning to the tab: confirm the stored session is still a valid admin.
  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;
    api("/admin/auth/me")
      .then((data) => {
        if (cancelled) return;
        if (data.user && String(data.user.role).toUpperCase() === "ADMIN") setUser(data.user);
        else clearSession();
      })
      .catch(() => { if (!cancelled) clearSession(); })
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="vc-admin">
      <AdminUIProvider>
        {checking ? (
          <div className={c("page-loading")}>Loading…</div>
        ) : user ? (
          <AdminShell user={user} onLogout={logout} />
        ) : (
          <AdminLogin onLoggedIn={setUser} />
        )}
      </AdminUIProvider>
    </div>
  );
}
