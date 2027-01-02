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

// Every Ventrix Hire account, including candidate accounts, so an admin can
// find and delete any email that blocks a new signup.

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

router.delete("/users/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return fail(res, 400, "Invalid user.");
  await hire(req, `/users/${id}`, { method: "DELETE" });
  res.json({ success: true });
}));

router.get("/subscriptions", wrap(async (req, res) => {
  const data = await hire(req, "/subscriptions");
  res.json({ success: true, items: (data.subscriptions || []).map(subscriptionDto) });
}));

router.patch("/subscriptions/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return fail(res, 400, "Invalid subscription.");
  const body = {};
  if (req.body?.status !== undefined) {
    if (!["active", "cancelled", "expired", "pending"].includes(req.body.status)) {
      return fail(res, 400, "Choose a valid subscription status.");
    }
    body.status = req.body.status;
  }
  if (req.body?.planId !== undefined) {
    const planId = idParam(req.body.planId);
    if (!planId) return fail(res, 400, "Choose a valid plan.");
    body.plan_id = planId;
  }
  if (req.body?.endsAt) {
    const endsAt = new Date(req.body.endsAt);
    if (Number.isNaN(endsAt.getTime())) return fail(res, 400, "Enter a valid end date.");
    body.ends_at = endsAt.toISOString();
  }
  if (!Object.keys(body).length) return fail(res, 400, "There is nothing to update.");
  const data = await hire(req, `/subscriptions/${id}`, { method: "PATCH", body });
  res.json({ success: true, item: data.subscription ? subscriptionDto(data.subscription) : { id } });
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
      description: p.description || "",
      features: Array.isArray(p.features) ? p.features : [],
      price: money(p.price),
      currency: p.currency || "INR",
      billing: p.billing_cycle || "",
      maxJobs: p.max_active_jobs,
      maxUsers: p.max_users,
      offerPrice: p.offer_price === null || p.offer_price === undefined ? null : money(p.offer_price),
      offerEndsAt: p.offer_ends_at || null,
      status: p.is_active === false ? "inactive" : "active",
      createdAt: pick(p, "createdAt", "created_at")
    }))
  });
}));

// Turns the admin form into Hire's plan fields. Returns an error message or the body.
function planBody(b) {
  const body = {};
  if (b.name !== undefined) {
    const name = String(b.name || "").trim();
    if (!name) return "Plan name cannot be empty.";
    body.name = name.slice(0, 100);
  }
  if (b.description !== undefined) body.description = String(b.description || "").slice(0, 1000);
  if (b.price !== undefined) {
    const price = Number(b.price);
    if (!Number.isFinite(price) || price < 0) return "Enter a valid price.";
    body.price = price;
  }
  if (b.billing !== undefined) {
    if (!["monthly", "yearly"].includes(b.billing)) return "Billing must be monthly or yearly.";
    body.billing_cycle = b.billing;
  }
  for (const [from, to] of [["maxJobs", "max_active_jobs"], ["maxUsers", "max_users"]]) {
    if (b[from] !== undefined && b[from] !== "") {
      const value = Number(b[from]);
      if (!Number.isInteger(value) || value < -1) return "Limits must be whole numbers (-1 = unlimited).";
      body[to] = value;
    }
  }
  if (b.features !== undefined) {
    const list = Array.isArray(b.features) ? b.features : String(b.features || "").split("\n");
    body.features = list.map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
  }
  if (b.status !== undefined) {
    if (!["active", "inactive"].includes(b.status)) return "Status must be active or inactive.";
    body.is_active = b.status === "active";
  }
  // Offer price until a date; empty fields remove the offer.
  if (b.offerPrice !== undefined) {
    if (b.offerPrice === null || b.offerPrice === "") {
      body.offer_price = null;
      body.offer_ends_at = null;
    } else {
      const offer = Number(b.offerPrice);
      if (!Number.isFinite(offer) || offer < 0) return "Enter a valid offer price.";
      const endsAt = new Date(b.offerEndsAt || "");
      if (!b.offerEndsAt || Number.isNaN(endsAt.getTime())) return "Choose the date the offer ends.";
      body.offer_price = offer;
      body.offer_ends_at = endsAt.toISOString();
    }
  }
  return body;
}

router.post("/plans", wrap(async (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim();
  if (!name) return fail(res, 400, "Plan name is required.");
  if (b.price === undefined || b.price === "") return fail(res, 400, "Enter a valid price.");
  const body = planBody(b);
  if (typeof body === "string") return fail(res, 400, body);
  body.slug = String(b.slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
  if (!body.slug) return fail(res, 400, "Enter a plan name with letters or numbers.");
  if (body.offer_price === null) {
    delete body.offer_price;
    delete body.offer_ends_at;
  }
  const data = await hire(req, "/plans", { method: "POST", body });
  if (body.is_active === false && data.plan?.id) {
    await hire(req, `/plans/${data.plan.id}`, { method: "PATCH", body: { is_active: false } });
  }
  res.status(201).json({ success: true, item: data.plan || null });
}));

router.patch("/plans/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return fail(res, 400, "Invalid plan.");
  const body = planBody(req.body || {});
  if (typeof body === "string") return fail(res, 400, body);
  if (!Object.keys(body).length) return fail(res, 400, "There is nothing to update.");
  const data = await hire(req, `/plans/${id}`, { method: "PATCH", body });
  res.json({ success: true, item: data.plan || { id } });
}));

// Tickets companies submit from the Customer Support page in Ventrix Hire.
const QUERY_STATUS = ["new", "contacted", "follow_up", "converted", "closed"];

function queryDto(q) {
  return {
    id: q.id,
    ticket: q.ticket_number || `#${q.id}`,
    subject: q.subject || "",
    description: q.description || "",
    name: q.customer_name || "",
    email: q.email || "",
    phone: q.phone_number || "",
    company: q.company_name || "",
    category: q.category || "",
    department: q.department || "",
    priority: q.priority || "medium",
    status: q.status || "new",
    reply: q.admin_reply || "",
    repliedAt: q.replied_at || null,
    createdAt: pick(q, "createdAt", "created_at")
  };
}

router.get("/support", wrap(async (req, res) => {
  const data = await hire(req, "/support/queries");
  res.json({ success: true, items: (data.queries || []).map(queryDto) });
}));

router.patch("/support/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const status = req.body?.status;
  if (!id) return fail(res, 400, "Invalid ticket.");
  if (!QUERY_STATUS.includes(status)) return fail(res, 400, "Invalid ticket status.");
  const data = await hire(req, `/support/queries/${id}`, { method: "PATCH", body: { status } });
  res.json({ success: true, item: queryDto(data.query || { id, status }) });
}));

router.post("/support/:id/reply", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return fail(res, 400, "Invalid ticket.");
  const message = String(req.body?.message || "").trim();
  if (message.length < 2) return fail(res, 400, "Write a reply first.");
  const status = req.body?.status || "contacted";
  if (!QUERY_STATUS.includes(status)) return fail(res, 400, "Invalid ticket status.");
  const data = await hire(req, `/support/queries/${id}/reply`, {
    method: "POST",
    body: { message: message.slice(0, 5000), status }
  });
  res.json({ success: true, item: queryDto(data.query || { id }) });
}));

/* ---------- Jobs ---------- */

router.get("/jobs", wrap(async (req, res) => {
  const data = await hire(req, "/jobs");
  res.json({
    success: true,
    items: (data.jobs || []).map((j) => ({
      id: j.id,
      title: j.title || "",
      company: j.company?.name || "",
      companyEmail: j.company?.email || "",
      department: j.department || "",
      location: j.location || "",
      type: j.job_type || "",
      status: j.status || "",
      applications: Number(j.applications_count) || 0,
      createdAt: pick(j, "createdAt", "created_at")
    }))
  });
}));

router.delete("/jobs/:id", wrap(async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) return fail(res, 400, "Invalid job.");
  const data = await hire(req, `/jobs/${id}`, { method: "DELETE" });
  res.json({ success: true, id, applications: data.applications || 0 });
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

// Remind companies that haven't verified: preview the list, then send.
router.get("/verifications/reminders", wrap(async (req, res) => {
  const data = await hire(req, "/company-verifications/reminders");
  res.json({
    success: true,
    count: data.count || 0,
    companies: data.companies || 0,
    recipients: data.recipients || []
  });
}));

router.post("/verifications/reminders", wrap(async (req, res) => {
  const data = await hire(req, "/company-verifications/reminders", { method: "POST", body: {} });
  res.json({ success: true, total: data.total || 0, sent: data.sent || 0, failed: data.failed || [] });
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
