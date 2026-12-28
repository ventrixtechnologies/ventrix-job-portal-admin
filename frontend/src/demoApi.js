// DEMO MODE ONLY (npm run dev:demo). Pretends to be the admin API using sample data kept in
// memory, so the UI can be checked without a backend, database or email.
// It is compiled out of real builds: see DEMO in adminApi.js.

const DAY = 864e5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ago = (days, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
let seq = 1;
const nid = () => `demo-${seq++}`;
const fail = (message) => { throw new Error(message); };

const db = {
  users: [
    { id: "admin", name: "Demo Admin", email: "admin@ventrixcarros.com", role: "admin", status: "active", createdAt: ago(120) },
    { id: "c1", name: "TechNova Solutions", email: "hr@technova.example", role: "employer", status: "active", createdAt: ago(60) },
    { id: "c2", name: "Creative Labs", email: "jobs@creativelabs.example", role: "employer", status: "active", createdAt: ago(45) },
    { id: "c3", name: "InsightWorks", email: "careers@insightworks.example", role: "employer", status: "active", createdAt: ago(30) },
    { id: "c4", name: "HelpDesk Pro", email: "team@helpdeskpro.example", role: "employer", status: "suspended", createdAt: ago(20) },
    { id: "s1", name: "Alex Kumar", email: "alex@example.com", role: "job-seeker", status: "active", createdAt: ago(3) },
    { id: "s2", name: "Priya Sharma", email: "priya@example.com", role: "job-seeker", status: "active", createdAt: ago(6) },
    { id: "s3", name: "Rahul Verma", email: "rahul@example.com", role: "job-seeker", status: "pending", createdAt: ago(9) },
    { id: "s4", name: "Sneha Reddy", email: "sneha@example.com", role: "job-seeker", status: "active", createdAt: ago(14) },
    { id: "s5", name: "Karan Mehta", email: "karan@example.com", role: "job-seeker", status: "active", createdAt: ago(25) },
    { id: "s6", name: "Ananya Singh", email: "ananya@example.com", role: "job-seeker", status: "active", createdAt: ago(40) },
    { id: "s7", name: "Vikram Rao", email: "vikram@example.com", role: "job-seeker", status: "suspended", createdAt: ago(70) },
    { id: "s8", name: "Meera Iyer", email: "meera@example.com", role: "job-seeker", status: "active", createdAt: ago(1) }
  ],
  jobs: [
    { id: "j1", title: "Frontend Developer", companyId: "c1", location: "Remote", jobType: "FULL_TIME", salaryMin: 600000, salaryMax: 1000000, status: "active", description: "Build and maintain the React web app.", createdAt: ago(5) },
    { id: "j2", title: "Product Design Intern", companyId: "c2", location: "Bengaluru", jobType: "INTERNSHIP", salaryMin: 25000, salaryMax: 25000, status: "active", description: "Help design new product screens.", createdAt: ago(2) },
    { id: "j3", title: "Data Analyst", companyId: "c3", location: "Hyderabad", jobType: "FULL_TIME", salaryMin: 400000, salaryMax: 700000, status: "active", description: "Turn data into weekly insights.", createdAt: ago(14) },
    { id: "j4", title: "Support Executive", companyId: "c4", location: "Pune", jobType: "PART_TIME", salaryMin: 300000, salaryMax: null, status: "closed", description: "Answer customer questions.", createdAt: ago(40) },
    { id: "j5", title: "Backend Engineer", companyId: "c1", location: "Remote", jobType: "REMOTE", salaryMin: 800000, salaryMax: 1400000, status: "active", description: "Build APIs with Node.js.", createdAt: ago(8) }
  ],
  applications: [
    { id: "a1", userId: "s1", jobId: "j1", status: "interview", createdAt: ago(1) },
    { id: "a2", userId: "s4", jobId: "j1", status: "applied", createdAt: ago(1, 14) },
    { id: "a3", userId: "s6", jobId: "j3", status: "offered", createdAt: ago(5) },
    { id: "a4", userId: "s3", jobId: "j3", status: "rejected", createdAt: ago(6) },
    { id: "a5", userId: "s1", jobId: "j2", status: "applied", createdAt: ago(2) },
    { id: "a6", userId: "s2", jobId: "j5", status: "shortlisted", createdAt: ago(3) },
    { id: "a7", userId: "s5", jobId: "j5", status: "under-review", createdAt: ago(3, 16) },
    { id: "a8", userId: "s8", jobId: "j1", status: "applied", createdAt: ago(0, 9) },
    { id: "a9", userId: "s2", jobId: "j1", status: "interview", createdAt: ago(4) },
    { id: "a10", userId: "s6", jobId: "j2", status: "withdrawn", createdAt: ago(7) },
    { id: "a11", userId: "s5", jobId: "j3", status: "applied", createdAt: ago(9) },
    { id: "a12", userId: "s4", jobId: "j5", status: "rejected", createdAt: ago(10) }
  ],
  interviews: [
    { id: "i1", applicationId: "a1", scheduledAt: ago(-2, 11), mode: "video", status: "scheduled", createdAt: ago(1) },
    { id: "i2", applicationId: "a9", scheduledAt: ago(-1, 15), mode: "phone", status: "scheduled", createdAt: ago(2) },
    { id: "i3", applicationId: "a3", scheduledAt: ago(4, 11), mode: "onsite", status: "completed", createdAt: ago(7) },
    { id: "i4", applicationId: "a4", scheduledAt: ago(5, 16), mode: "phone", status: "cancelled", createdAt: ago(8) }
  ]
};

/* ---- shapes the real API returns ---- */
const user = (id) => db.users.find((u) => u.id === id);
const money = (v) => `₹${Number(v).toLocaleString("en-IN")}`;
const salary = (j) =>
  j.salaryMin == null && j.salaryMax == null ? ""
    : j.salaryMin != null && j.salaryMax != null && j.salaryMin !== j.salaryMax
      ? `${money(j.salaryMin)} – ${money(j.salaryMax)}`
      : money(j.salaryMin ?? j.salaryMax);
const jobDto = (j) => ({
  ...j, company: user(j.companyId)?.name || "", salary: salary(j),
  applications: db.applications.filter((a) => a.jobId === j.id).length
});
const appDto = (a) => {
  const j = db.jobs.find((x) => x.id === a.jobId);
  return {
    id: a.id, candidateName: user(a.userId).name, email: user(a.userId).email,
    jobTitle: j.title, company: user(j.companyId).name, status: a.status, createdAt: a.createdAt
  };
};
const ivDto = (i) => {
  const a = db.applications.find((x) => x.id === i.applicationId);
  return { ...appDto(a), id: i.id, applicationId: a.id, scheduledAt: i.scheduledAt, mode: i.mode, status: i.status, createdAt: i.createdAt };
};

/* ---- dashboard (same rules as the real server) ---- */
function startFor(range) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  if (range === "today") return t.getTime();
  if (["7", "30", "90"].includes(range)) return t.getTime() - (Number(range) - 1) * DAY;
  return null;
}
function dashboard(q) {
  const start = startFor(q.get("range") || "all");
  const inR = (d) => start === null || new Date(d).getTime() >= start;
  const role = q.get("role") || "all", jobStatus = q.get("jobStatus") || "active", appStatus = q.get("appStatus") || "all";
  const users = db.users.filter((u) => u.role !== "admin" && inR(u.createdAt) && (role === "all" || u.role === role));
  const jobs = db.jobs.filter((j) => inR(j.createdAt) && (jobStatus === "all" || j.status === jobStatus));
  const apps = db.applications.filter((a) => inR(a.createdAt));
  const shown = apps.filter((a) => appStatus === "all" || a.status === appStatus);
  const n = (...s) => apps.filter((a) => s.includes(a.status)).length;
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    series.push({
      label: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }).replace(",", ""),
      value: db.applications.filter((a) => { const t = new Date(a.createdAt).getTime(); return t >= d.getTime() && t < d.getTime() + DAY; }).length
    });
  }
  return {
    success: true,
    stats: {
      totalUsers: users.length, jobSeekers: users.filter((u) => u.role === "job-seeker").length,
      employers: users.filter((u) => u.role === "employer").length, jobs: jobs.length,
      totalApplications: shown.length, interviews: db.interviews.filter((i) => inR(i.createdAt)).length,
      offered: n("offered"), rejected: n("rejected")
    },
    series,
    funnel: { applied: n("applied", "under-review"), shortlisted: n("shortlisted"), interview: n("interview"), offered: n("offered"), rejected: n("rejected") },
    recentApplications: shown.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5).map(appDto)
  };
}

/* ---- request router ---- */
export async function demoRequest(path, { method = "GET", body } = {}, storedUser) {
  await sleep(180);
  const url = new URL(path, "http://demo");
  const p = url.pathname;
  const m = p.match(/^\/admin\/(users|jobs|applications|interviews)(?:\/([^/]+))?$/);

  if (p === "/admin/auth/login") {
    if (!body?.email || !body?.password) fail("Email and password are required.");
    return { success: true, otpRequired: true, email: body.email };
  }
  if (p === "/admin/auth/verify-otp") {
    if (body?.otp !== "123456") fail("That code is incorrect. Please try again.");
    const email = String(body.email || "admin@ventrixcarros.com").toLowerCase();
    return { success: true, token: "demo-token", user: { id: "admin", name: "Demo Admin", email, role: "ADMIN" } };
  }
  if (p === "/admin/auth/resend-otp") return { success: true };
  if (p === "/admin/auth/me") {
    if (!storedUser) fail("Session is no longer valid.");
    return { success: true, user: storedUser };
  }
  if (p === "/admin/auth/change-password") {
    if (body?.newPassword?.length < 8) fail("The new password must be 8 to 72 characters.");
    return { success: true };
  }
  if (p === "/admin/dashboard") return dashboard(url.searchParams);
  if (p.startsWith("/admin/hire/")) {
    // Demo mode has no Ventrix Hire data; show empty pages instead of errors.
    if (method !== "GET") fail("Ventrix Hire is not available in demo mode.");
    return { success: true, connected: false, items: [], stats: {}, recentCompanies: [], recentPayments: [] };
  }
  if (p === "/admin/support" || p.startsWith("/admin/support/")) {
    // Demo mode keeps no tickets.
    if (method !== "GET") fail("Support tickets are not available in demo mode.");
    return { success: true, items: [] };
  }
  if (!m) fail("Route not found.");

  const [, coll, id] = m;
  const list = db[coll];

  if (method === "GET" && coll === "users" && id) {
    const u = user(id);
    if (!u) fail("User not found.");
    return { success: true, item: { ...u, signIn: [], profile: null, activity: null, applications: [] } };
  }
  if (method === "GET") {
    const dto = { users: (x) => x, jobs: jobDto, applications: appDto, interviews: ivDto }[coll];
    return { success: true, items: list.slice().reverse().map(dto) };
  }

  if (method === "POST") {
    if (coll === "users") {
      if (db.users.some((u) => u.email === String(body.email).toLowerCase())) fail("An account with this email already exists.");
      if (!body.password || body.password.length < 8) fail("The temporary password must be 8 to 72 characters.");
      const row = { id: nid(), name: body.name, email: body.email.toLowerCase(), role: body.role, status: "active", createdAt: new Date().toISOString() };
      db.users.push(row);
      return { success: true, item: row };
    }
    if (coll === "jobs") {
      if (!user(body.companyId)) fail("Choose a valid company account.");
      if (body.salaryMin != null && body.salaryMax != null && body.salaryMin > body.salaryMax) fail("Minimum salary can't be higher than maximum salary.");
      const row = { id: nid(), title: body.title, companyId: body.companyId, location: body.location || "", jobType: body.jobType, salaryMin: body.salaryMin, salaryMax: body.salaryMax, status: body.status || "active", description: body.description, createdAt: new Date().toISOString() };
      db.jobs.push(row);
      return { success: true, item: jobDto(row) };
    }
    if (coll === "interviews") {
      const a = db.applications.find((x) => x.id === body.applicationId);
      if (!a) fail("Application not found.");
      if (["rejected", "withdrawn"].includes(a.status)) fail("You can't schedule an interview for a rejected or withdrawn application.");
      const row = { id: nid(), applicationId: a.id, scheduledAt: body.scheduledAt, mode: body.mode, status: "scheduled", createdAt: new Date().toISOString() };
      db.interviews.push(row);
      if (a.status !== "offered") a.status = "interview";
      return { success: true, item: ivDto(row) };
    }
  }

  const row = list.find((r) => r.id === id);
  if (!row) fail("Record not found.");

  if (method === "PATCH") {
    if (coll === "users") {
      if (row.role === "admin") fail("Administrator accounts can't be changed here.");
      row.status = body.status;
      return { success: true, item: row };
    }
    if (coll === "applications") {
      if (row.status === "withdrawn") fail("The candidate withdrew this application. It can't be changed.");
      row.status = body.status;
      return { success: true, item: appDto(row) };
    }
    Object.assign(row, body);
    return { success: true, item: coll === "jobs" ? jobDto(row) : ivDto(row) };
  }

  if (method === "DELETE") {
    if (coll === "users") {
      if (row.role === "admin") fail("Administrator accounts can't be changed here.");
      if (db.jobs.some((j) => j.companyId === row.id)) fail("This company still has job postings. Delete or close its jobs first.");
      db.applications = db.applications.filter((a) => a.userId !== row.id);
    }
    db[coll] = list.filter((r) => r.id !== id);
    return { success: true };
  }
  fail("Route not found.");
}
