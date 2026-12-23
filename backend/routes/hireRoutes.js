// Ventrix Hire (HR app) data for the admin panel.
//
// The admin panel never connects to Hire's database. Its server calls Hire's own
// admin API with a shared service key (HIRE_ADMIN_KEY here, ADMIN_SERVICE_KEY on
// Hire), so Hire keeps its own rules and logs every change. The key stays on this
// server; the browser only ever talks to this admin API.
const express = require("express");

const router = express.Router();

const TIMEOUT_MS = 45000; // Render can take a while to wake a sleeping service.

function config() {
  const base = String(process.env.HIRE_API_URL || "").trim().replace(/\/+$/, "");
  const key = String(process.env.HIRE_ADMIN_KEY || "");
  return { base, key, ready: Boolean(base) && key.length >= 32 };
}

const wrap = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

const fail = (res, status, message) =>
  res.status(status).json({ success: false, message });

async function hire(req, path, { method = "GET", body } = {}) {
  const { base, key, ready } = config();
  if (!ready) {
    const error = new Error(
      "Ventrix Hire is not connected. Set HIRE_API_URL and HIRE_ADMIN_KEY on the admin server."
    );
    error.status = 503;
    throw error;
  }

  let response;
  try {
    response = await fetch(`${base}/admin${path}`, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Admin-Service-Key": key,
        "X-Admin-Actor": req.adminName || "Admin panel"
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (cause) {
    const error = new Error("Ventrix Hire did not respond. Please try again in a minute.");
    error.status = 502;
    error.cause = cause;
    throw error;
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok || data.success === false) {
    const error = new Error(
      response.status === 401
        ? "Ventrix Hire rejected the admin key. Check that HIRE_ADMIN_KEY matches ADMIN_SERVICE_KEY on Hire."
        : data.message || `Ventrix Hire returned an error (${response.status}).`
    );
    error.status = response.status >= 500 || response.status === 401 ? 502 : response.status;
    throw error;
  }
  return data;
}

const pick = (row, ...names) => {
  for (const n of names) if (row && row[n] !== undefined && row[n] !== null) return row[n];
  return null;
};
const money = (v) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const idParam = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

function companyDto(c) {
  return {
    id: c.id,
    name: c.name || "",
    email: c.email || "",
    location: c.location || "",
    industry: c.industry || "",
    size: c.company_size || "",
    website: c.website || "",
    status: c.status || "pending",
    users: c.users || 0,
    activeJobs: c.activeJobs || 0,
    createdAt: pick(c, "createdAt", "created_at")
  };
}

function subscriptionDto(s) {
  return {
    id: s.id,
    company: s.company?.name || "",
    companyId: s.company?.id || pick(s, "company_id"),
    plan: s.plan?.name || "",
    price: money(s.plan?.price),
    currency: s.plan?.currency || "INR",
    billing: s.plan?.billing_cycle || "",
    status: s.status || "pending",
    startsAt: pick(s, "starts_at", "startsAt"),
    endsAt: pick(s, "ends_at", "endsAt"),
    autoRenew: Boolean(pick(s, "auto_renew", "autoRenew")),
    createdAt: pick(s, "createdAt", "created_at")
  };
}

function paymentDto(p) {
  return {
    id: p.id,
    company: p.company?.name || "",
    companyEmail: p.company?.email || "",
    plan: p.subscription?.plan?.name || "",
    amount: money(p.amount),
    currency: p.currency || "INR",
    status: p.status || "",
    provider: p.provider || "",
    paymentId: p.provider_payment_id || "",
    orderId: p.provider_order_id || "",
    method: p.payment_method || "",
    createdAt: pick(p, "createdAt", "created_at")
  };
}

function ticketDto(t) {
  return {
    id: t.id,
    subject: t.subject || "",
    description: t.description || "",
    company: t.company_name || "",
    email: t.contact_email || "",
    priority: t.priority || "medium",
    status: t.status || "open",
    createdAt: pick(t, "createdAt", "created_at")
  };
}

router.get("/status", (req, res) => {
  res.json({ success: true, connected: config().ready });
});

router.get("/dashboard", wrap(async (req, res) => {
  const [dash, subs, pays, comps] = await Promise.all([
    hire(req, "/dashboard"),
    hire(req, "/subscriptions"),
    hire(req, "/payments"),
    hire(req, "/companies")
  ]);

  // New companies per month for the last 6 months (India time).
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const IST_MS = 330 * 60000;
  const nowIst = new Date(Date.now() + IST_MS);
  const companySeries = [];
  for (let i = 5; i >= 0; i--) {
    const y = nowIst.getUTCFullYear();
    const m = nowIst.getUTCMonth() - i;
    const from = Date.UTC(y, m, 1) - IST_MS;
    const to = Date.UTC(y, m + 1, 1) - IST_MS;
    const d = new Date(Date.UTC(y, m, 1));
    companySeries.push({
      label: `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
      value: (comps.companies || []).filter((c) => {
        const t = new Date(pick(c, "createdAt", "created_at")).getTime();
        return t >= from && t < to;
      }).length
    });
  }
  res.json({
    success: true,
    stats: {
      companies: dash.stats?.totalCompanies || 0,
      users: dash.stats?.totalUsers || 0,
      activeJobs: dash.stats?.activeJobs || 0,
      monthlyRevenue: money(dash.stats?.monthlyRevenue),
      totalRevenue: money(pays.stats?.paidAmount),
      paidPayments: pays.stats?.paid || 0,
      activeSubscriptions: subs.stats?.active || 0,
      cancelledSubscriptions: subs.stats?.cancelled || 0,
      expiredSubscriptions: subs.stats?.expired || 0
    },
    companySeries,
    subscriptionStatus: {
      active: subs.stats?.active || 0,
      pending: subs.stats?.pending || 0,
      cancelled: subs.stats?.cancelled || 0,
      expired: subs.stats?.expired || 0
    },
    companyStatus: {
      active: comps.stats?.activeCompanies || 0,
      pending: comps.stats?.pendingCompanies || 0,
      inactive: comps.stats?.inactiveCompanies || 0
    },
    recentCompanies: (dash.recentCompanies || []).map(companyDto),
    recentPayments: (pays.payments || []).slice(0, 5).map(paymentDto)
  });
}));

router.get("/companies", wrap(async (req, res) => {
  const data = await hire(req, "/companies");
  res.json({ success: true, items: (data.companies || []).map(companyDto) });
}));

router.patch("/companies/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const status = req.body?.status;
  if (!id) return fail(res, 400, "Invalid company.");
  if (!["active", "inactive", "pending"].includes(status)) {
    return fail(res, 400, "Status must be active, inactive or pending.");
  }
  const data = await hire(req, `/companies/${id}`, { method: "PATCH", body: { status } });
  res.json({ success: true, item: companyDto(data.company || {}) });
}));

router.get("/users", wrap(async (req, res) => {
  const data = await hire(req, "/users");
  res.json({
    success: true,
    items: (data.users || []).map((u) => ({
      id: u.id,
      name: u.name || "",
      email: u.email || "",
      role: u.role || "",
      company: u.companyName || "",
      createdAt: pick(u, "createdAt", "created_at")
    }))
  });
}));

router.get("/subscriptions", wrap(async (req, res) => {
  const data = await hire(req, "/subscriptions");
  res.json({ success: true, items: (data.subscriptions || []).map(subscriptionDto) });
}));

router.patch("/subscriptions/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const status = req.body?.status;
  if (!id) return fail(res, 400, "Invalid subscription.");
  if (!["active", "cancelled", "expired", "pending"].includes(status)) {
    return fail(res, 400, "Choose a valid subscription status.");
  }
  const data = await hire(req, `/subscriptions/${id}`, { method: "PATCH", body: { status } });
  res.json({ success: true, item: data.subscription ? { id, status: data.subscription.status } : { id, status } });
}));

router.get("/payments", wrap(async (req, res) => {
  const data = await hire(req, "/payments");
  res.json({ success: true, items: (data.payments || []).map(paymentDto) });
}));

router.get("/plans", wrap(async (req, res) => {
  const data = await hire(req, "/plans");
  res.json({
    success: true,
    items: (data.plans || []).map((p) => ({
      id: p.id,
      name: p.name || "",
      slug: p.slug || "",
      price: money(p.price),
      currency: p.currency || "INR",
      billing: p.billing_cycle || "",
      maxJobs: p.max_active_jobs,
      maxUsers: p.max_users,
      status: p.is_active === false ? "inactive" : "active",
      createdAt: pick(p, "createdAt", "created_at")
    }))
  });
}));

router.get("/support", wrap(async (req, res) => {
  const data = await hire(req, "/support");
  res.json({ success: true, items: (data.tickets || []).map(ticketDto) });
}));

router.patch("/support/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const status = req.body?.status;
  if (!id) return fail(res, 400, "Invalid ticket.");
  if (!["open", "in_progress", "resolved"].includes(status)) {
    return fail(res, 400, "Status must be open, in progress or resolved.");
  }
  const data = await hire(req, `/support/${id}`, { method: "PATCH", body: { status } });
  res.json({ success: true, item: ticketDto(data.ticket || { id, status }) });
}));

// Errors from Hire carry a status; show their message instead of a generic one.
/* ---------- Company verification (GSTIN / Udyam) ---------- */

function verificationDto(v) {
  return {
    id: v.companyId,
    companyId: v.companyId,
    name: v.companyName || "",
    email: v.companyEmail || "",
    website: v.website || "",
    location: v.location || "",
    logo: typeof v.logo === "string" && v.logo.startsWith("data:image/") ? v.logo : "",
    hrName: v.hrName || "",
    hrEmail: v.hrEmail || "",
    state: v.stateName || "",
    gstin: v.gstin || "",
    udyam: v.udyamNumber || "",
    method: v.method || "",
    status: v.status || "pending",
    checks: v.checks || null,
    note: v.note || "",
    reviewedBy: v.reviewedBy || "",
    reviewedAt: v.reviewedAt || null,
    createdAt: v.submittedAt || null
  };
}

router.get("/verifications", wrap(async (req, res) => {
  const data = await hire(req, "/company-verifications");
  res.json({ success: true, items: (data.verifications || []).map(verificationDto) });
}));

router.patch("/verifications/:companyId", wrap(async (req, res) => {
  const id = idParam(req.params.companyId);
  const status = req.body?.status;
  const note = String(req.body?.note || "").trim().slice(0, 500);
  if (!id) return fail(res, 400, "Invalid company.");
  if (!["approved", "rejected"].includes(status)) {
    return fail(res, 400, "Status must be approved or rejected.");
  }
  if (status === "rejected" && !note) {
    return fail(res, 400, "Add a short reason so the company knows what to fix.");
  }
  const data = await hire(req, `/company-verifications/${id}`, {
    method: "PATCH",
    body: { status, note }
  });
  res.json({ success: true, item: data.verification });
}));

router.use((error, req, res, next) => {
  if (!error.status) return next(error);
  if (error.cause) console.error("Ventrix Hire request failed:", error.cause.message);
  return fail(res, error.status, error.message);
});

module.exports = router;
