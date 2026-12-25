import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./adminApi.js";
import {
  c, label, num, fmtDate, fmtDateTime, inRange,
  useAdminUI, useAdminList,
  Badge, PersonCell, StatCards, ErrorBanner, DataTable, Actions, ActionButton,
  DetailList, DetailModal, FormModal
} from "./ui.jsx";

/* ---------- shared option lists ---------- */

export const RANGE_OPTS = [
  ["all", "All time"], ["today", "Today"], ["7", "Last 7 days"],
  ["30", "Last 30 days"], ["90", "Last 90 days"]
];
const ROLES = [["job-seeker", "Job seeker"], ["employer", "Employer"]];
const JOB_STATUS = [["active", "Active"], ["closed", "Closed"]];
const JOB_TYPES = [
  ["FULL_TIME", "Full time"], ["PART_TIME", "Part time"], ["INTERNSHIP", "Internship"],
  ["CONTRACT", "Contract"], ["REMOTE", "Remote"]
];
// Statuses an admin can set (candidates withdraw their own applications).
const APP_STATUS = [
  ["applied", "Applied"], ["under-review", "Under review"], ["shortlisted", "Shortlisted"],
  ["interview", "Interview"], ["offered", "Offered"], ["rejected", "Rejected"]
];
const MODES = [["video", "Video"], ["phone", "Phone"], ["onsite", "On-site"]];

/* ---------- generic list page (Users, Jobs, Applications, Interviews) ---------- */

export const searchFilter = (ph, keys) => ({ id: "q", type: "search", ph, keys });
export const selectFilter = (id, name, opts, key) => ({ id, type: "select", label: name, opts, key });
export const rangeFilter = (dateKey) => ({ id: "range", type: "select", label: "Date range", opts: RANGE_OPTS, dateKey });

function passes(filter, row, value) {
  if (filter.type === "search") {
    const text = value.toLowerCase().trim();
    return !text || filter.keys.some((k) => String(row[k] || "").toLowerCase().includes(text));
  }
  if (filter.dateKey) return inRange(row[filter.dateKey], value);
  return value === "all" || row[filter.key] === value;
}

export async function mutate(ctx, action, successMessage) {
  try {
    await action();
    ctx.ui.toast(successMessage);
    await ctx.reload(true);
  } catch (error) {
    ctx.ui.toast(error.message, "error");
  }
}

export function ListPage({ cfg }) {
  const ui = useAdminUI();
  const { rows, loading, error, reload } = useAdminList(cfg.path);
  const [vals, setVals] = useState(() =>
    Object.fromEntries(cfg.filters.map((f) => [f.id, f.type === "search" ? "" : "all"]))
  );
  const [modal, setModal] = useState(null);

  // setModal(() => render): a bare function would be treated as a state updater.
  const ctx = { ui, reload, open: (render) => setModal(() => render), close: () => setModal(null) };
  const filtered = useMemo(
    () => rows.filter((r) => cfg.filters.every((f) => passes(f, r, vals[f.id]))),
    [rows, vals, cfg]
  );
  const empty = rows.length
    ? { t: `No ${cfg.noun} match your filters`, s: "Try a different search or clear the filters." }
    : { t: `No ${cfg.noun} yet`, s: cfg.emptyText };

  return (
    <>
      <ErrorBanner message={error} onRetry={() => reload()} />
      <StatCards items={cfg.stats(rows)} loading={loading} />
      <section className={c("panel")}>
        <div className={c("panel-header")}>
          <div>
            <h2>{cfg.heading}</h2>
            <p>{cfg.hint}</p>
          </div>
          <div className={c("panel-actions")}>
            {cfg.headerBtn2 && (
              <button
                className={c("btn btn-light")} type="button"
                disabled={loading || !filtered.length}
                onClick={() => cfg.onHeader2(ctx, filtered)}
              >
                {cfg.headerBtn2}
              </button>
            )}
            {cfg.headerBtn && (
              <button className={c("btn btn-primary")} type="button" onClick={() => cfg.onHeader(ctx)}>
                {cfg.headerBtn}
              </button>
            )}
          </div>
        </div>
        <div className={c("toolbar")}>
          {cfg.filters.map((f) =>
            f.type === "search" ? (
              <label key={f.id} className={c("search")}>
                <input
                  className={c("input")} type="search" placeholder={f.ph} aria-label={f.ph}
                  value={vals[f.id]} onChange={(e) => setVals((v) => ({ ...v, [f.id]: e.target.value }))}
                />
              </label>
            ) : (
              <select
                key={f.id} className={c("input")} aria-label={f.label} value={vals[f.id]}
                onChange={(e) => setVals((v) => ({ ...v, [f.id]: e.target.value }))}
              >
                {f.opts.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            )
          )}
        </div>
        <DataTable
          cols={cfg.cols(ctx)} rows={filtered} loading={loading} empty={empty}
          resetKey={JSON.stringify(vals)}
        />
      </section>
      {modal && modal(ctx.close)}
    </>
  );
}

/* ---------- Dashboard ---------- */

const DASH_DEFAULTS = { range: "all", role: "all", jobStatus: "active", appStatus: "all" };

function FilterSelect({ id, name, opts, value, onChange }) {
  return (
    <div className={c("filter-group")}>
      <label className={c("filter-label")} htmlFor={id}>{name}</label>
      <select id={id} className={c("input")} value={value} onChange={(e) => onChange(e.target.value)}>
        {opts.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  );
}

export function DashboardView() {
  const [filters, setFilters] = useState(DASH_DEFAULTS);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({
        ...filters, tzOffset: String(new Date().getTimezoneOffset())
      });
      const result = await api(`/admin/dashboard?${query}`);
      if (mine === latest.current) setData(result);
    } catch (e) {
      if (mine === latest.current) { setData(null); setError(e.message); }
    }
    if (mine === latest.current) setLoading(false);
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
  const d = data || {};
  const s = d.stats || {};
  const v = (x) => (x === undefined || x === null ? "—" : num(x));
  const jobsLabel = filters.jobStatus === "all" ? "Total jobs" : `${label(filters.jobStatus)} jobs`;
  const appsLabel = filters.appStatus === "all" ? "Total applications" : `${label(filters.appStatus)} applications`;

  const series = d.series || [];
  const maxBar = Math.max(1, ...series.map((p) => Number(p.value) || 0));
  const f = d.funnel || {};
  const funnel = [
    ["Applied", f.applied, "blue"], ["Shortlisted", f.shortlisted, "purple"],
    ["Interview", f.interview, "orange"], ["Offered", f.offered, "green"], ["Rejected", f.rejected, "red"]
  ];
  const maxFunnel = Math.max(1, ...funnel.map((i) => Number(i[1]) || 0));

  return (
    <>
      <section className={c("card filter-card")}>
        <h2>Filter dashboard data</h2>
        <div className={c("filters")}>
          <FilterSelect id="fRange" name="Date range" opts={RANGE_OPTS} value={filters.range} onChange={set("range")} />
          <FilterSelect id="fRole" name="User role" value={filters.role} onChange={set("role")}
            opts={[["all", "All users"], ["job-seeker", "Job seekers"], ["employer", "Employers"]]} />
          <FilterSelect id="fJob" name="Job status" value={filters.jobStatus} onChange={set("jobStatus")}
            opts={[["active", "Active jobs"], ["closed", "Closed jobs"], ["all", "All jobs"]]} />
          <FilterSelect id="fApp" name="Application status" value={filters.appStatus} onChange={set("appStatus")}
            opts={[["all", "All applications"], ...APP_STATUS]} />
          <div className={c("filter-group")}>
            <button className={c("btn btn-light")} type="button" onClick={() => setFilters(DASH_DEFAULTS)}>
              Reset filters
            </button>
          </div>
        </div>
      </section>

      <ErrorBanner message={error} onRetry={load} />
      <StatCards loading={loading} items={[
        ["Total users", v(s.totalUsers), "blue", "◉", "on website"],
        ["Job seekers", v(s.jobSeekers), "blue", "◉"],
        ["Employers", v(s.employers), "purple", "▣"],
        [jobsLabel, v(s.jobs), "green", "⌕"],
        [appsLabel, v(s.totalApplications), "orange", "▤"],
        ["Interviews", v(s.interviews), "blue", "◉", "scheduled so far"],
        ["Offered", v(s.offered), "purple", "✓", "candidates got offers"],
        ["Rejected", v(s.rejected), "red", "✕", "applications"]
      ]} />

      <div className={c("two-col")}>
        <section className={c("panel")}>
          <div className={c("panel-header")}>
            <div><h2>Applications</h2><p>New applications in the last 14 days.</p></div>
          </div>
          <div className={c("panel-body")}>
            <div className={c("bars")}>
              {series.some((p) => Number(p.value) > 0) ? (
                series.map((p) => (
                  <div key={p.label} className={c("bar")} title={`${p.label}: ${p.value || 0}`}>
                    <span className={c("bar-val")}>{p.value || 0}</span>
                    <div className={c("bar-track")}>
                      <i style={{ height: `${Math.max(4, ((Number(p.value) || 0) / maxBar) * 100)}%` }} />
                    </div>
                    <em>{p.label}</em>
                  </div>
                ))
              ) : (
                <div className={c("empty")} style={{ margin: "auto" }}>
                  <strong>{loading ? "Loading…" : "No applications yet"}</strong>
                  <p>The chart fills in as candidates apply.</p>
                </div>
              )}
            </div>
          </div>
        </section>
        <section className={c("panel")}>
          <div className={c("panel-header")}>
            <div><h2>Hiring pipeline</h2><p>Where candidates are right now.</p></div>
          </div>
          <div className={c("panel-body")}>
            {funnel.map(([name, value, tone]) => (
              <div key={name} className={c("fun")}>
                <div className={c("fun-top")}><span>{name}</span><strong>{v(value)}</strong></div>
                <div className={c("fun-track")}>
                  <i className={c(`fill-${tone}`)} style={{ width: `${((Number(value) || 0) / maxFunnel) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className={c("panel")}>
        <div className={c("panel-header")}>
          <div><h2>Recent applications</h2><p>Latest candidate activity.</p></div>
          <Link className={c("btn btn-light")} to="/applications">View all</Link>
        </div>
        <DataTable
          loading={loading} rows={d.recentApplications || []} pageSize={5}
          empty={{ t: "No applications yet", s: "Candidate applications appear here." }}
          cols={[
            { h: "Candidate", render: (a) => <PersonCell name={a.candidateName} email={a.email} /> },
            { h: "Job", render: (a) => a.jobTitle },
            { h: "Company", render: (a) => a.company },
            { h: "Applied", render: (a) => fmtDate(a.createdAt) },
            { h: "Status", render: (a) => <Badge value={a.status} /> }
          ]}
        />
      </section>
    </>
  );
}

/* ---------- Users ---------- */

const usersCfg = {
  path: "/admin/users", noun: "users", heading: "Job portal users",
  hint: "Job seekers and employers on the job portal. Ventrix Hire users are on the Hire side.", headerBtn: "Add user",
  emptyText: "Job seekers and employers appear here after they register.",
  filters: [
    searchFilter("Search name, email, phone or location", ["name", "email", "phone", "location", "headline"]),
    selectFilter("role", "User role", [["all", "All roles"], ...ROLES, ["admin", "Admin"]], "role"),
    selectFilter("status", "Status", [["all", "All statuses"], ["active", "Active"], ["pending", "Pending"], ["suspended", "Suspended"]], "status"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Total users", num(r.length), "blue", "◉", "registered"],
    ["Job seekers", num(r.filter((x) => x.role === "job-seeker").length), "blue", "◉"],
    ["Employers", num(r.filter((x) => x.role === "employer").length), "purple", "▣"],
    ["Suspended", num(r.filter((x) => x.status === "suspended").length), "red", "✕", "blocked"]
  ],
  cols: (ctx) => [
    { h: "Name", render: (u) => (
      <>
        <strong>{u.name}</strong>
        {u.headline && <small>{u.headline}</small>}
      </>
    ) },
    { h: "Contact", render: (u) => (
      u.source === "ventrix-hire"
        ? <small>Posts jobs from Ventrix Hire</small>
        : <>
            <span>{u.email}</span>
            {u.phone && <small>{u.phone}</small>}
          </>
    ) },
    { h: "Role", render: (u) => label(u.role) },
    { h: "Location", render: (u) => u.location || "—" },
    { h: "Applications", render: (u) => (u.role === "job-seeker" ? num(u.applications) : "—") },
    { h: "Joined", render: (u) => fmtDate(u.createdAt) },
    { h: "Status", render: (u) => <Badge value={u.status} /> },
    { h: "Actions", render: (u) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <UserDetailModal user={u} onClose={close} />
        ))}>View</ActionButton>
        {u.role !== "admin" && u.source !== "ventrix-hire" && (
          <>
            <ActionButton onClick={() => changeUserStatus(ctx, u)}>
              {u.status === "suspended" ? "Activate" : "Suspend"}
            </ActionButton>
            <ActionButton danger onClick={() => deleteUser(ctx, u)}>Delete</ActionButton>
          </>
        )}
      </Actions>
    ) }
  ],
  headerBtn2: "Export CSV",
  onHeader2: (ctx, rows) => exportUsersCsv(rows, ctx),
  onHeader: (ctx) => ctx.open((close) => (
    <FormModal
      title="Add user" submit="Add user" onClose={close}
      intro="The user can sign in with this temporary password and change it in Settings."
      fields={[
        { name: "name", label: "Full name", required: true, full: true, maxLength: 100 },
        { name: "email", label: "Email", type: "email", required: true, full: true },
        { name: "role", label: "Role", type: "select", options: ROLES, def: "job-seeker" },
        { name: "password", label: "Temporary password", required: true, ph: "At least 8 characters" }
      ]}
      onSubmit={async (d) => {
        await api("/admin/users", { method: "POST", body: d });
        ctx.ui.toast("User added");
        await ctx.reload(true);
      }}
    />
  ))
};

async function changeUserStatus(ctx, u) {
  const suspend = u.status !== "suspended";
  const ok = await ctx.ui.confirm({
    title: suspend ? "Suspend this user?" : "Activate this user?",
    message: suspend
      ? `${u.name} will not be able to sign in until you activate the account again.`
      : `${u.name} will be able to sign in again.`,
    label: suspend ? "Suspend user" : "Activate user",
    danger: suspend
  });
  if (!ok) return;
  mutate(ctx, () => api(`/admin/users/${encodeURIComponent(u.id)}`, {
    method: "PATCH", body: { status: suspend ? "suspended" : "active" }
  }), suspend ? "User suspended" : "User activated");
}

async function deleteUser(ctx, u) {
  const ok = await ctx.ui.confirm({
    title: "Delete this user?",
    message: `${u.name} and all of their data (applications, resumes, saved jobs) will be permanently removed.`,
    label: "Delete user", danger: true
  });
  if (!ok) return;
  mutate(ctx, () => api(`/admin/users/${encodeURIComponent(u.id)}`, { method: "DELETE" }), "User deleted");
}


/* ---------- user detail and export ---------- */

function csvCell(value) {
  let text = String(value ?? "");
  // Stop spreadsheet apps from running cell text as a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function exportUsersCsv(rows, ctx) {
  const head = ["Name", "Email", "Phone", "Role", "Headline", "Location",
    "Profile completion %", "Applications", "Sign-in", "Status", "Joined"];
  const lines = [head, ...rows.map((u) => [
    u.name, u.email, u.phone, label(u.role), u.headline, u.location,
    u.role === "job-seeker" ? u.completion : "", u.role === "job-seeker" ? u.applications : "",
    u.source === "ventrix-hire" ? "" : u.signIn || "password", label(u.status), fmtDate(u.createdAt)
  ])].map((r) => r.map(csvCell).join(","));
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ventrix-users-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  ctx.ui.toast(`Exported ${rows.length} users`);
}

function UserDetailModal({ user, onClose }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    api(`/admin/users/${encodeURIComponent(user.id)}`)
      .then((d) => live && setDetail(d.item))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [user.id]);

  const d = detail || user;
  const p = detail?.profile;
  const a = detail?.activity;
  const link = (url) => (url ? <a href={url} target="_blank" rel="noopener noreferrer">{url}</a> : "—");
  const text = (v) => (v ? <span style={{ whiteSpace: "pre-wrap" }}>{v}</span> : "—");

  const rows = [
    ["Name", d.name],
    ["Email", d.email || "—"],
    ["Role", label(d.role)],
    ["Status", <Badge key="s" value={d.status} />],
    ["Signs in with", detail ? (detail.signIn.length ? detail.signIn.map(label).join(", ") : "Email and password") : "…"],
    ["Joined", fmtDate(d.createdAt)]
  ];

  if (d.role === "job-seeker" && detail) {
    if (p) {
      rows.push(
        ["Phone", p.phone || "—"],
        ["Location", p.location || "—"],
        ["Headline", p.headline || "—"],
        ["Profile completion", `${p.completion}%`],
        ["Skills", p.skills.length ? p.skills.join(", ") : "—"],
        ["Preferred role", p.preferredRole || "—"],
        ["Preferred location", p.preferredLocation || "—"],
        ["Job type", p.jobType ? label(p.jobType) : "—"],
        ["About", text(p.bio)],
        ["Education", text(p.education)],
        ["Experience", text(p.experience)],
        ["LinkedIn", link(p.linkedinUrl)],
        ["GitHub", link(p.githubUrl)],
        ["Portfolio", link(p.portfolioUrl)]
      );
    } else {
      rows.push(["Profile", "Not filled in yet"]);
    }
    if (a) {
      rows.push(
        ["Applications", num(a.applications)],
        ["Saved jobs", num(a.savedJobs)],
        ["AI resume score", a.latestResumeScore
          ? `${a.latestResumeScore.score}/100 for ${a.latestResumeScore.role} (${fmtDate(a.latestResumeScore.at)})`
          : "Not analyzed"],
        ["Resumes built", num(a.resumes)],
        ["Mock interviews", `${num(a.mockInterviewsCompleted)} completed of ${num(a.mockInterviews)}` +
          (a.bestInterviewScore ? `, best score ${a.bestInterviewScore}/100` : "")],
        ["Cover letters", num(a.coverLetters)],
        ["Career roadmaps", a.roadmaps.length ? a.roadmaps.join(", ") : "—"],
        ["Salary reports", num(a.salaryReports)]
      );
    }
    if (detail.applications?.length) {
      rows.push(["Recent applications", (
        <ul key="apps" style={{ margin: 0, paddingLeft: 18 }}>
          {detail.applications.map((x) => (
            <li key={x.id}>
              {x.jobTitle} at {x.company}: {label(x.status)} ({fmtDate(x.createdAt)})
            </li>
          ))}
        </ul>
      )]);
    }
  }

  if (d.role === "employer" && a) rows.push(["Jobs posted", num(a.postedJobs)]);
  if (error) rows.push(["Note", `Couldn't load full details: ${error}`]);
  if (!detail && !error) rows.push(["", "Loading details…"]);

  return <DetailModal title="User details" onClose={onClose} rows={rows} />;
}

export const UsersView = () => <ListPage cfg={usersCfg} />;

/* ---------- Jobs ---------- */

async function openJobForm(ctx, job) {
  let employers;
  try {
    const data = await api("/admin/users");
    employers = data.items.filter((u) => u.role === "employer");
  } catch (error) {
    ctx.ui.toast(error.message, "error");
    return;
  }
  if (!employers.length) {
    ctx.ui.toast("Add an employer account first (Users → Add user).", "error");
    return;
  }

  const money = (value) => (value === "" ? null : Number(value));
  ctx.open((close) => (
    <FormModal
      title={job ? "Edit job" : "Add job"} submit={job ? "Save changes" : "Add job"} onClose={close}
      values={job || {}}
      fields={[
        { name: "title", label: "Job title", required: true, full: true, maxLength: 191 },
        { name: "companyId", label: "Company account", type: "select", required: true, full: true,
          options: employers.map((e) => [e.id, `${e.name} (${e.email})`]) },
        { name: "location", label: "Location", maxLength: 191 },
        { name: "jobType", label: "Job type", type: "select", options: JOB_TYPES, def: "FULL_TIME" },
        { name: "salaryMin", label: "Minimum salary (₹)", type: "number", min: 0, step: 1 },
        { name: "salaryMax", label: "Maximum salary (₹)", type: "number", min: 0, step: 1 },
        { name: "status", label: "Status", type: "select", options: JOB_STATUS, def: "active" },
        { name: "description", label: "Description", type: "textarea", required: true, full: true, max: 20000 }
      ]}
      onSubmit={async (d) => {
        const body = { ...d, salaryMin: money(d.salaryMin), salaryMax: money(d.salaryMax) };
        await api(job ? `/admin/jobs/${encodeURIComponent(job.id)}` : "/admin/jobs", {
          method: job ? "PATCH" : "POST", body
        });
        ctx.ui.toast(job ? "Job updated" : "Job added");
        await ctx.reload(true);
      }}
    />
  ));
}

const jobsCfg = {
  path: "/admin/jobs", noun: "jobs", heading: "Job postings",
  hint: "Edit, close, reopen, or remove job listings.", headerBtn: "Add job",
  emptyText: "Job listings appear here once employers post them.",
  filters: [
    searchFilter("Search title, company or location", ["title", "company", "location"]),
    selectFilter("status", "Job status", [["all", "All jobs"], ...JOB_STATUS], "status"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Total jobs", num(r.length), "blue", "⌕", "all listings"],
    ["Active", num(r.filter((x) => x.status === "active").length), "green", "✓", "live now"],
    ["Closed", num(r.filter((x) => x.status === "closed").length), "red", "✕", "or expired"],
    ["Applications", num(r.reduce((n, x) => n + x.applications, 0)), "orange", "▤", "on these jobs"]
  ],
  cols: (ctx) => [
    { h: "Job title", render: (j) => <strong>{j.title}</strong> },
    { h: "Company", render: (j) => j.company },
    { h: "Location", render: (j) => j.location || "—" },
    { h: "Salary", render: (j) => j.salary || "—" },
    { h: "Applications", render: (j) => num(j.applications) },
    { h: "Status", render: (j) => <Badge value={j.status} /> },
    { h: "Actions", render: (j) => (
      <Actions>
        <ActionButton onClick={() => openJobForm(ctx, j)}>Edit</ActionButton>
        <ActionButton onClick={() => mutate(ctx, () => api(`/admin/jobs/${encodeURIComponent(j.id)}`, {
          method: "PATCH", body: { status: j.status === "active" ? "closed" : "active" }
        }), j.status === "active" ? "Job closed" : "Job reopened")}>
          {j.status === "active" ? "Close" : "Reopen"}
        </ActionButton>
        <ActionButton danger onClick={async () => {
          const ok = await ctx.ui.confirm({
            title: "Delete this job?",
            message: `${j.title} at ${j.company} and its applications will be removed. This cannot be undone.`,
            label: "Delete job", danger: true
          });
          if (ok) mutate(ctx, () => api(`/admin/jobs/${encodeURIComponent(j.id)}`, { method: "DELETE" }), "Job deleted");
        }}>Delete</ActionButton>
      </Actions>
    ) }
  ],
  onHeader: (ctx) => openJobForm(ctx, null)
};

export const JobsView = () => <ListPage cfg={jobsCfg} />;

/* ---------- Applications ---------- */

const applicationsCfg = {
  path: "/admin/applications", noun: "applications", heading: "Candidate applications",
  hint: "Open an application to update its status. The candidate is notified.",
  emptyText: "Applications appear here once candidates apply for jobs.",
  filters: [
    searchFilter("Search candidate, job or company", ["candidateName", "email", "jobTitle", "company"]),
    selectFilter("status", "Application status", [["all", "All applications"], ...APP_STATUS, ["withdrawn", "Withdrawn"]], "status"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Total applications", num(r.length), "orange", "▤"],
    ["Interview stage", num(r.filter((x) => x.status === "interview").length), "blue", "◉"],
    ["Offered", num(r.filter((x) => x.status === "offered").length), "purple", "✓"],
    ["Rejected", num(r.filter((x) => x.status === "rejected").length), "red", "✕"]
  ],
  cols: (ctx) => [
    { h: "Candidate", render: (a) => <PersonCell name={a.candidateName} email={a.email} /> },
    { h: "Job", render: (a) => a.jobTitle },
    { h: "Company", render: (a) => a.company },
    { h: "Applied", render: (a) => fmtDate(a.createdAt) },
    { h: "Status", render: (a) => <Badge value={a.status} /> },
    { h: "Actions", render: (a) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => applicationModal(ctx, a, close))}>
          View / update
        </ActionButton>
      </Actions>
    ) }
  ]
};

function applicationModal(ctx, a, close) {
  const details = [
    ["Candidate", a.candidateName], ["Email", a.email], ["Job", a.jobTitle],
    ["Company", a.company], ["Applied", fmtDate(a.createdAt)]
  ];
  if (a.status === "withdrawn") {
    return (
      <DetailModal title="Application details" onClose={close}
        rows={[...details, ["Status", <Badge key="s" value="withdrawn" />]]} />
    );
  }
  return (
    <FormModal
      title="Application details" submit="Update status" onClose={close}
      intro={<DetailList rows={details} />}
      fields={[{ name: "status", label: "Application status", type: "select", options: APP_STATUS, full: true }]}
      values={{ status: a.status }}
      onSubmit={async (d) => {
        await api(`/admin/applications/${encodeURIComponent(a.id)}`, { method: "PATCH", body: { status: d.status } });
        ctx.ui.toast("Application updated");
        await ctx.reload(true);
      }}
    />
  );
}

export const ApplicationsView = () => <ListPage cfg={applicationsCfg} />;

/* ---------- Interviews ---------- */

async function openScheduleForm(ctx) {
  let applications;
  try {
    const data = await api("/admin/applications");
    applications = data.items.filter((a) => !["rejected", "withdrawn"].includes(a.status));
  } catch (error) {
    ctx.ui.toast(error.message, "error");
    return;
  }
  if (!applications.length) {
    ctx.ui.toast("There are no open applications to schedule an interview for.", "error");
    return;
  }
  ctx.open((close) => (
    <FormModal
      title="Schedule interview" submit="Schedule" onClose={close}
      intro="The application moves to the Interview stage and the candidate is notified."
      fields={[
        { name: "applicationId", label: "Application", type: "select", required: true, full: true,
          options: applications.map((a) => [a.id, `${a.candidateName} — ${a.jobTitle} (${a.company})`]) },
        { name: "scheduledAt", label: "Date and time", type: "datetime-local", required: true },
        { name: "mode", label: "Mode", type: "select", options: MODES, def: "video" }
      ]}
      onSubmit={async (d) => {
        await api("/admin/interviews", {
          method: "POST",
          body: { applicationId: d.applicationId, mode: d.mode, scheduledAt: new Date(d.scheduledAt).toISOString() }
        });
        ctx.ui.toast("Interview scheduled");
        await ctx.reload(true);
      }}
    />
  ));
}

const interviewsCfg = {
  path: "/admin/interviews", noun: "interviews", heading: "Interviews",
  hint: "Schedule interviews and mark them completed or cancelled.", headerBtn: "Schedule interview",
  emptyText: "Interviews appear here once you schedule them.",
  filters: [
    searchFilter("Search candidate, job or company", ["candidateName", "jobTitle", "company"]),
    selectFilter("status", "Interview status", [["all", "All interviews"], ["scheduled", "Scheduled"], ["completed", "Completed"], ["cancelled", "Cancelled"]], "status"),
    selectFilter("mode", "Mode", [["all", "All modes"], ...MODES], "mode"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Total interviews", num(r.length), "blue", "◉"],
    ["Scheduled", num(r.filter((x) => x.status === "scheduled").length), "orange", "▤", "upcoming"],
    ["Completed", num(r.filter((x) => x.status === "completed").length), "green", "✓"],
    ["Cancelled", num(r.filter((x) => x.status === "cancelled").length), "red", "✕"]
  ],
  cols: (ctx) => [
    { h: "Candidate", render: (i) => <strong>{i.candidateName}</strong> },
    { h: "Job", render: (i) => i.jobTitle },
    { h: "Company", render: (i) => i.company },
    { h: "Date and time", render: (i) => fmtDateTime(i.scheduledAt) },
    { h: "Mode", render: (i) => label(i.mode) },
    { h: "Status", render: (i) => <Badge value={i.status} /> },
    { h: "Actions", render: (i) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <DetailModal title="Interview details" onClose={close} rows={[
            ["Candidate", i.candidateName], ["Email", i.email], ["Job", i.jobTitle], ["Company", i.company],
            ["Date and time", fmtDateTime(i.scheduledAt)], ["Mode", label(i.mode)],
            ["Status", <Badge key="s" value={i.status} />]
          ]} />
        ))}>View</ActionButton>
        {i.status === "scheduled" && (
          <>
            <ActionButton onClick={() => setInterviewStatus(ctx, i, "completed")}>Complete</ActionButton>
            <ActionButton danger onClick={() => setInterviewStatus(ctx, i, "cancelled")}>Cancel</ActionButton>
          </>
        )}
      </Actions>
    ) }
  ],
  onHeader: openScheduleForm
};

async function setInterviewStatus(ctx, interview, status) {
  const done = status === "completed";
  const ok = await ctx.ui.confirm({
    title: done ? "Mark as completed?" : "Cancel this interview?",
    message: `${interview.candidateName} · ${interview.jobTitle} at ${interview.company}`,
    label: done ? "Mark completed" : "Cancel interview", danger: !done
  });
  if (!ok) return;
  mutate(ctx, () => api(`/admin/interviews/${encodeURIComponent(interview.id)}`, {
    method: "PATCH", body: { status }
  }), done ? "Interview completed" : "Interview cancelled");
}

export const InterviewsView = () => <ListPage cfg={interviewsCfg} />;

/* ---------- Settings ---------- */

export function SettingsView({ user, onLogout }) {
  const { toast } = useAdminUI();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (form.next.length < 8) return setError("Use at least 8 characters for the new password.");
    if (form.next.length > 72) return setError("The new password can be at most 72 characters.");
    if (form.next !== form.confirm) return setError("The new password and confirmation don't match.");
    if (form.next === form.current) return setError("Choose a password different from the current one.");

    setBusy(true);
    try {
      await api("/admin/auth/change-password", {
        method: "PUT", body: { currentPassword: form.current, newPassword: form.next }
      });
      toast("Password changed");
      setForm({ current: "", next: "", confirm: "" });
    } catch (ex) {
      setError(ex.message);
    }
    setBusy(false);
  }

  return (
    <div className={c("settings-grid")}>
      <section className={c("panel")}>
        <div className={c("panel-header")}>
          <div><h2>Admin account</h2><p>The account you are signed in with.</p></div>
        </div>
        <div className={c("panel-body")}>
          <DetailList rows={[["Name", user.name || "Admin"], ["Email", user.email || "—"], ["Role", "Administrator"]]} />
        </div>
      </section>

      <section className={c("panel")}>
        <div className={c("panel-header")}>
          <div><h2>Change password</h2><p>Use 8 to 72 characters.</p></div>
        </div>
        <div className={c("panel-body")}>
          <form id="va-pw-form" className={c("form-grid")} onSubmit={submit}>
            <label className={c("field full")}><span>Current password</span>
              <input className={c("input")} type="password" autoComplete="current-password" required value={form.current} onChange={set("current")} />
            </label>
            <label className={c("field")}><span>New password</span>
              <input className={c("input")} type="password" autoComplete="new-password" required value={form.next} onChange={set("next")} />
            </label>
            <label className={c("field")}><span>Confirm new password</span>
              <input className={c("input")} type="password" autoComplete="new-password" required value={form.confirm} onChange={set("confirm")} />
            </label>
          </form>
          {error && <div className={c("form-error")} role="alert">{error}</div>}
          <div style={{ marginTop: 16 }}>
            <button className={c("btn btn-primary")} type="submit" form="va-pw-form" disabled={busy}>
              {busy ? "Saving…" : "Change password"}
            </button>
          </div>
        </div>
      </section>

      <section className={c("panel")}>
        <div className={c("panel-header")}>
          <div><h2>Session</h2><p>Ends your session on this browser.</p></div>
          <button className={c("btn btn-danger")} type="button" onClick={onLogout}>Log out</button>
        </div>
      </section>
    </div>
  );
}
