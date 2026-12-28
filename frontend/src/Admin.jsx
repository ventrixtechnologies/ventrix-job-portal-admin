import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import "./Admin.css";
import {
  DEMO, api, clearSession, getToken, setUnauthorizedHandler
} from "./adminApi.js";
import AdminLogin from "./AdminLogin.jsx";
import { HIRE_APP_URL, WEBSITE_URL } from "./config.js";
import { AdminUIProvider, c, initials } from "./ui.jsx";
import {
  DashboardView, UsersView, JobsView, InterviewsView, ApplicationsView, SettingsView
} from "./views.jsx";
import {
  HireDashboardView, HireCompaniesView, HireUsersView, HireSubscriptionsView,
  HireJobsView, HirePaymentsView, HirePlansView, HireSupportView, HireVerificationsView,
  PortalSupportView
} from "./hireViews.jsx";

const PAGES = [
  { path: "dashboard", icon: "▤", name: "Dashboard", title: "Admin dashboard",
    sub: "Track users, jobs, interviews, applications, and hiring results." },
  { path: "users", icon: "◉", name: "Users", title: "Job portal users", sub: "Job seekers and employers on the job portal." },
  { path: "jobs", icon: "⌕", name: "Jobs", title: "Jobs", sub: "Edit, close, reopen, or remove job listings." },
  { path: "interviews", icon: "◉", name: "Interviews", title: "Interviews",
    sub: "Schedule interviews and track completed and cancelled ones." },
  { path: "applications", icon: "▤", name: "Applications", title: "Applications",
    sub: "See every application and update its hiring status." },
  { path: "support", icon: "?", name: "Support", title: "Support tickets",
    sub: "Help requests from job seekers." },
  { path: "settings", icon: "⚙", name: "Settings", title: "Settings", sub: "Manage your admin account and security." }
];

// Ventrix Hire (HR app) pages live under /hire/...
const HIRE_PAGES = [
  { path: "hire/dashboard", icon: "▤", name: "Overview", title: "Ventrix Hire overview",
    sub: "Companies, plans and revenue on the HR app." },
  { path: "hire/companies", icon: "▣", name: "Companies", title: "Companies",
    sub: "Every company that uses Ventrix Hire." },
  { path: "hire/verifications", icon: "◈", name: "Verifications", title: "Company verification",
    sub: "Approve companies before they can pay." },
  { path: "hire/users", icon: "◉", name: "HR users", title: "HR users",
    sub: "Recruiters, company admins and candidates on Ventrix Hire." },
  { path: "hire/jobs", icon: "▣", name: "Jobs", title: "Jobs", sub: "Jobs companies have posted." },
  { path: "hire/subscriptions", icon: "✓", name: "Subscriptions", title: "Subscriptions",
    sub: "Which plan each company is on." },
  { path: "hire/payments", icon: "₹", name: "Payments", title: "Payments",
    sub: "Plan payments made through Razorpay." },
  { path: "hire/plans", icon: "▤", name: "Plans", title: "Plans", sub: "Plans companies can buy." },
  { path: "hire/support", icon: "?", name: "Support", title: "Support tickets",
    sub: "Help requests from companies." },
  { path: "settings", icon: "⚙", name: "Settings", title: "Settings", sub: "Manage your admin account and security." }
];

const SIDES = {
  portal: { name: "Job Portal", brand: "Ventrix CareerOS", icon: "▣", pages: PAGES, home: "/dashboard" },
  hire: { name: "Ventrix Hire", brand: "Ventrix Hire", icon: "◫", pages: HIRE_PAGES, home: "/hire/dashboard" }
};
const SIDE_KEY = "ventrixAdminSide";

function SideSwitch({ side, onChange }) {
  const wrapRef = useRef(null);
  const [knob, setKnob] = useState(null);
  const [moves, setMoves] = useState(0);

  // Place the knob under the selected button, and again if the layout changes.
  useLayoutEffect(() => {
    const place = () => {
      const btn = wrapRef.current?.querySelector(`[data-side="${side}"]`);
      if (btn) setKnob({ x: btn.offsetLeft, w: btn.offsetWidth });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [side]);

  const pick = (key) => {
    if (key === side) return;
    setMoves((n) => n + 1);
    onChange(key);
  };

  return (
    <div className={c("side-switch")} role="tablist" aria-label="Switch dashboard" ref={wrapRef}>
      {knob && (
        <span
          className={c("side-knob")} aria-hidden="true"
          style={{ transform: `translateX(${knob.x}px)`, width: knob.w }}
        >
          {/* Re-mounted on each move so the squash animation plays again. */}
          <i key={moves} className={c(moves ? "side-knob-fill squash" : "side-knob-fill")} />
        </span>
      )}
      {Object.entries(SIDES).map(([key, s]) => (
        <button
          key={key} type="button" role="tab" aria-selected={side === key} data-side={key}
          className={c(side === key ? "side-btn active" : "side-btn")}
          onClick={() => pick(key)}
        >
          <span className={c("side-icon")} aria-hidden="true">{s.icon}</span>
          {s.name}
        </button>
      ))}
    </div>
  );
}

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
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  // Settings is shared, so it keeps whichever side was open last.
  const [side, setSide] = useState(() =>
    pathname.startsWith("/hire") || sessionStorage.getItem(SIDE_KEY) === "hire" ? "hire" : "portal"
  );
  useEffect(() => {
    if (pathname.startsWith("/hire")) setSide("hire");
    else if (pathname !== "/settings") setSide("portal");
  }, [pathname]);
  useEffect(() => { sessionStorage.setItem(SIDE_KEY, side); }, [side]);

  const pages = SIDES[side].pages;
  const page = pages.find((p) => pathname === `/${p.path}`) || pages[0];
  const switchSide = (next) => {
    if (next === side) return;
    setSide(next);
    navigate(SIDES[next].home);
  };

  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => { document.title = `${page.title} | VentrixCarros Admin`; }, [page]);

  return (
    <div className={c("admin-layout")}>
      <aside className={c(menuOpen ? "sidebar open" : "sidebar")}>
        <Link to={SIDES[side].home} className={c("sidebar-logo")} aria-label="Dashboard"><Logo /></Link>
        <div className={c("side-brand")}>
          <strong>{SIDES[side].brand}</strong>
          <span className={c("admin-tag")}>Admin</span>
        </div>
        <ul className={c("sidebar-menu")}>
          {pages.map((p) => (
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
            <a
              href={side === "hire" ? HIRE_APP_URL : WEBSITE_URL}
              className={c("sidebar-link")} target="_blank" rel="noreferrer"
            >
              <span className={c("sidebar-icon")}>↗</span>
              {side === "hire" ? "View Ventrix Hire" : "View job portal"}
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
          <SideSwitch side={side} onChange={switchSide} />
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
          <Route path="support" element={<PortalSupportView />} />
          <Route path="settings" element={<SettingsView user={user} onLogout={onLogout} />} />
          <Route path="hire" element={<Navigate to="/hire/dashboard" replace />} />
          <Route path="hire/dashboard" element={<HireDashboardView />} />
          <Route path="hire/companies" element={<HireCompaniesView />} />
          <Route path="hire/verifications" element={<HireVerificationsView />} />
          <Route path="hire/users" element={<HireUsersView />} />
          <Route path="hire/subscriptions" element={<HireSubscriptionsView />} />
          <Route path="hire/payments" element={<HirePaymentsView />} />
          <Route path="hire/plans" element={<HirePlansView />} />
          <Route path="hire/support" element={<HireSupportView />} />
          <Route path="hire/jobs" element={<HireJobsView />} />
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
