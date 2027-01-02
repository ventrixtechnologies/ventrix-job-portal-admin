// Ventrix Hire (HR app) pages. Data comes from /admin/hire/*, which the admin
// API reads from Hire's own admin API.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./adminApi.js";
import {
  c, label, num, fmtDate, fmtDateTime,
  Badge, PersonCell, StatCards, ErrorBanner, DataTable, Actions, ActionButton, DetailModal, FormModal
} from "./ui.jsx";
import { ListPage, mutate, searchFilter, selectFilter, rangeFilter } from "./views.jsx";

const rupees = (amount, currency = "INR") =>
  currency === "INR"
    ? `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
    : `${currency} ${Number(amount || 0).toLocaleString("en-IN")}`;

const statusFilter = (opts) =>
  selectFilter("status", "Status", [["all", "All statuses"], ...opts], "status");

async function setStatus(ctx, { path, name, from, to, danger, app = "Ventrix Hire" }) {
  const ok = await ctx.ui.confirm({
    title: `Change status to ${label(to)}?`,
    message: `${name} will change from ${label(from)} to ${label(to)} in ${app}.`,
    label: `Set ${label(to)}`,
    danger
  });
  if (!ok) return;
  mutate(ctx, () => api(path, { method: "PATCH", body: { status: to } }), "Status updated");
}

/* ---------- Overview ---------- */

export function HireDashboardView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api("/admin/hire/dashboard"));
    } catch (e) {
      setData(null);
      setError(e.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const s = data?.stats || {};
  const v = (x) => (x === undefined || x === null ? "—" : num(x));
  const series = data?.companySeries || [];
  const maxBar = Math.max(1, ...series.map((p) => p.value));
  const ps = data?.subscriptionStatus || {};
  const planRows = [
    ["Active", ps.active, "green"], ["Pending", ps.pending, "orange"],
    ["Cancelled", ps.cancelled, "red"], ["Expired", ps.expired, "purple"]
  ];
  const maxPlan = Math.max(1, ...planRows.map((r) => Number(r[1]) || 0));
  const cs = data?.companyStatus || {};
  const companyRows = [
    ["Verified (active)", cs.active, "green"], ["Pending approval", cs.pending, "orange"],
    ["Inactive", cs.inactive, "red"]
  ];
  const maxCompany = Math.max(1, ...companyRows.map((r) => Number(r[1]) || 0));

  return (
    <>
      <ErrorBanner message={error} onRetry={load} />
      <StatCards loading={loading} items={[
        ["Companies", v(s.companies), "purple", "▣", "on Ventrix Hire"],
        ["HR users", v(s.users), "blue", "◉", "all roles"],
        ["Active jobs", v(s.activeJobs), "green", "⌕"],
        ["Active plans", v(s.activeSubscriptions), "blue", "✓", "subscriptions"],
        ["Revenue this month", data ? rupees(s.monthlyRevenue) : "—", "green", "₹"],
        ["Total revenue", data ? rupees(s.totalRevenue) : "—", "green", "₹", `${v(s.paidPayments)} paid payments`],
        ["Cancelled plans", v(s.cancelledSubscriptions), "orange", "✕"],
        ["Expired plans", v(s.expiredSubscriptions), "red", "◷"]
      ]} />

      <div className={c("two-col")}>
        <section className={c("panel")}>
          <div className={c("panel-header")}>
            <div><h2>New companies</h2><p>Companies that joined Ventrix Hire each month.</p></div>
          </div>
          <div className={c("panel-body")}>
            <div className={c("bars")}>
              {series.some((p) => p.value > 0) ? (
                series.map((p) => (
                  <div key={p.label} className={c("bar")} title={`${p.label}: ${p.value}`}>
                    <span className={c("bar-val")}>{p.value}</span>
                    <div className={c("bar-track")}>
                      <i style={{ height: `${Math.max(4, (p.value / maxBar) * 100)}%` }} />
                    </div>
                    <em>{p.label}</em>
                  </div>
                ))
              ) : (
                <div className={c("empty")} style={{ margin: "auto" }}>
                  <strong>{loading ? "Loading…" : "No new companies in the last 6 months"}</strong>
                  <p>The chart fills in as companies sign up.</p>
                </div>
              )}
            </div>
          </div>
        </section>
        <section className={c("panel")}>
          <div className={c("panel-header")}>
            <div><h2>Plan status</h2><p>Where company subscriptions stand now.</p></div>
          </div>
          <div className={c("panel-body")}>
            {planRows.map(([name, value, tone]) => (
              <div key={name} className={c("fun")}>
                <div className={c("fun-top")}><span>{name}</span><strong>{v(value)}</strong></div>
                <div className={c("fun-track")}>
                  <i className={c(`fill-${tone}`)} style={{ width: `${((Number(value) || 0) / maxPlan) * 100}%` }} />
                </div>
              </div>
            ))}
            <div className={c("fun-top")} style={{ marginTop: 18 }}>
              <span>Company verification</span>
            </div>
            {companyRows.map(([name, value, tone]) => (
              <div key={name} className={c("fun")}>
                <div className={c("fun-top")}><span>{name}</span><strong>{v(value)}</strong></div>
                <div className={c("fun-track")}>
                  <i className={c(`fill-${tone}`)} style={{ width: `${((Number(value) || 0) / maxCompany) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className={c("two-col")}>
        <section className={c("panel")}>
          <div className={c("panel-header")}>
            <div><h2>Newest companies</h2><p>Companies that signed up on Ventrix Hire.</p></div>
            <Link className={c("btn btn-light")} to="/hire/companies">View all</Link>
          </div>
          <DataTable
            loading={loading} rows={data?.recentCompanies || []} pageSize={5}
            empty={{ t: "No companies yet", s: "Companies appear here after they sign up on Ventrix Hire." }}
            cols={[
              { h: "Company", render: (x) => <PersonCell name={x.name} email={x.email} /> },
              { h: "Active jobs", render: (x) => num(x.activeJobs) },
              { h: "Joined", render: (x) => fmtDate(x.createdAt) },
              { h: "Status", render: (x) => <Badge value={x.status} /> }
            ]}
          />
        </section>
        <section className={c("panel")}>
          <div className={c("panel-header")}>
            <div><h2>Latest payments</h2><p>Plan purchases through Razorpay.</p></div>
            <Link className={c("btn btn-light")} to="/hire/payments">View all</Link>
          </div>
          <DataTable
            loading={loading} rows={data?.recentPayments || []} pageSize={5}
            empty={{ t: "No payments yet", s: "Payments appear here when a company buys a plan." }}
            cols={[
              { h: "Company", render: (x) => <PersonCell name={x.company} email={x.plan} /> },
              { h: "Amount", render: (x) => rupees(x.amount, x.currency) },
              { h: "Status", render: (x) => <Badge value={x.status} /> }
            ]}
          />
        </section>
      </div>
    </>
  );
}

/* ---------- Companies ---------- */

const COMPANY_STATUS = [["active", "Active"], ["pending", "Pending"], ["inactive", "Inactive"]];

const companiesCfg = {
  path: "/admin/hire/companies", noun: "companies", heading: "Companies on Ventrix Hire",
  hint: "Every company that uses the HR app.",
  emptyText: "Companies appear here after they sign up on Ventrix Hire.",
  filters: [
    searchFilter("Search company, email or location", ["name", "email", "location", "industry"]),
    statusFilter(COMPANY_STATUS),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Companies", num(r.length), "purple", "▣"],
    ["Active", num(r.filter((x) => x.status === "active").length), "green", "✓"],
    ["Pending", num(r.filter((x) => x.status === "pending").length), "orange", "◷"],
    ["Inactive", num(r.filter((x) => x.status === "inactive").length), "red", "✕"]
  ],
  cols: (ctx) => [
    { h: "Company", render: (x) => <PersonCell name={x.name} email={x.email} /> },
    { h: "Location", render: (x) => x.location || "—" },
    { h: "HR users", render: (x) => num(x.users) },
    { h: "Active jobs", render: (x) => num(x.activeJobs) },
    { h: "Joined", render: (x) => fmtDate(x.createdAt) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <DetailModal title="Company details" onClose={close} rows={[
            ["Company", x.name], ["Email", x.email || "—"], ["Location", x.location || "—"],
            ["Industry", x.industry || "—"], ["Size", x.size || "—"], ["Website", x.website || "—"],
            ["HR users", num(x.users)], ["Active jobs", num(x.activeJobs)],
            ["Joined", fmtDate(x.createdAt)], ["Status", <Badge key="s" value={x.status} />]
          ]} />
        ))}>View</ActionButton>
        {x.status !== "active" && (
          <ActionButton onClick={() => setStatus(ctx, {
            path: `/admin/hire/companies/${x.id}`, name: x.name, from: x.status, to: "active"
          })}>Activate</ActionButton>
        )}
        {x.status !== "inactive" && (
          <ActionButton danger onClick={() => setStatus(ctx, {
            path: `/admin/hire/companies/${x.id}`, name: x.name, from: x.status, to: "inactive", danger: true
          })}>Deactivate</ActionButton>
        )}
      </Actions>
    ) }
  ]
};
export const HireCompaniesView = () => <ListPage cfg={companiesCfg} />;

/* ---------- Company verification ---------- */

// Official portals where an admin can confirm a registration by hand.
const GST_PORTAL = "https://services.gst.gov.in/services/searchtp";
const UDYAM_PORTAL = "https://udyamregistration.gov.in/Udyam_Verify.aspx";

const VERIFY_STATUS = [["pending", "Pending"], ["approved", "Approved"], ["rejected", "Rejected"]];
const METHOD_LABEL = { gstin: "GSTIN (automatic)", udyam: "Udyam (manual)", admin: "Approved by admin", legacy: "Existing company" };

function copyAndOpen(ctx, value, url) {
  if (navigator.clipboard && value) navigator.clipboard.writeText(value).catch(() => {});
  window.open(url, "_blank", "noopener,noreferrer");
  if (value) ctx.ui.toast(`${value} copied. Paste it on the portal.`);
}

async function approveCompany(ctx, x) {
  const ok = await ctx.ui.confirm({
    title: `Approve ${x.name}?`,
    message: "They'll get an email saying they can now choose a plan and pay.",
    label: "Approve"
  });
  if (!ok) return;
  mutate(ctx, () => api(`/admin/hire/verifications/${x.companyId}`, {
    method: "PATCH", body: { status: "approved" }
  }), `${x.name} approved`);
}

function rejectCompany(ctx, x) {
  ctx.open((close) => (
    <FormModal
      title={`Reject ${x.name}?`}
      intro="The company gets an email with this reason and can submit its details again."
      submit="Reject"
      fields={[{
        name: "note", label: "Reason (shown to the company)", type: "textarea", full: true,
        required: true, max: 500, ph: "e.g. We couldn't find this Udyam number on the Udyam portal."
      }]}
      onClose={close}
      onSubmit={async (data) => {
        await api(`/admin/hire/verifications/${x.companyId}`, {
          method: "PATCH", body: { status: "rejected", note: data.note }
        });
        ctx.ui.toast(`${x.name} rejected`);
        await ctx.reload(true);
      }}
    />
  ));
}

async function remindUnverified(ctx) {
  let preview;
  try {
    preview = await api("/admin/hire/verifications/reminders");
  } catch (error) {
    ctx.ui.toast(error.message || "Could not load the list.", "error");
    return;
  }
  if (!preview.count) {
    ctx.ui.toast("Every active company has verified or is waiting for review. Nobody to remind.");
    return;
  }
  const names = preview.recipients.slice(0, 5).map((x) => x.companyName || x.email).join(", ");
  const more = preview.count > 5 ? ` and ${preview.count - 5} more` : "";
  const ok = await ctx.ui.confirm({
    title: `Email ${preview.count} HR user${preview.count === 1 ? "" : "s"}?`,
    message:
      `${preview.companies} compan${preview.companies === 1 ? "y has" : "ies have"} not verified yet (${names}${more}). ` +
      "Each HR user gets an email asking them to log in and enter their GSTIN or Udyam number. " +
      "Deactivated companies, companies waiting for review and companies with a plan are left out.",
    label: "Send emails"
  });
  if (!ok) return;
  try {
    const r = await api("/admin/hire/verifications/reminders", { method: "POST", body: {} });
    ctx.ui.toast(r.failed?.length
      ? `Sent ${r.sent} of ${r.total}. ${r.failed.length} failed: ${r.failed.map((f) => f.email).join(", ")}`
      : `Reminder sent to ${r.sent} HR user${r.sent === 1 ? "" : "s"}.`);
  } catch (error) {
    ctx.ui.toast(error.message || "Sending failed.", "error");
  }
}

const verificationsCfg = {
  path: "/admin/hire/verifications", noun: "verification requests", heading: "Company verification",
  hint: "Companies must be verified before they can pay. GSTINs that pass the checks are approved automatically; Udyam numbers need you to check them on the Udyam portal.",
  emptyText: "Requests appear here when new companies sign up.",
  headerBtn: "Email unverified companies",
  onHeader: (ctx) => remindUnverified(ctx),
  filters: [
    searchFilter("Search company, HR, GSTIN or Udyam", ["name", "email", "hrName", "hrEmail", "gstin", "udyam"]),
    statusFilter(VERIFY_STATUS),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Waiting for you", num(r.filter((x) => x.status === "pending").length), "orange", "◷"],
    ["Approved", num(r.filter((x) => x.status === "approved").length), "green", "✓"],
    ["Rejected", num(r.filter((x) => x.status === "rejected").length), "red", "✕"],
    ["Requests", num(r.length), "purple", "▣"]
  ],
  cols: (ctx) => [
    { h: "Logo", render: (x) => x.logo
      ? <img src={x.logo} alt="" style={{ width: 36, height: 36, objectFit: "contain", borderRadius: 8 }} />
      : "—" },
    { h: "Company", render: (x) => <PersonCell name={x.name} email={x.hrEmail || x.email} /> },
    { h: "State", render: (x) => x.state || "—" },
    { h: "GSTIN / Udyam", render: (x) => x.gstin || x.udyam || "—" },
    { h: "Checked by", render: (x) => METHOD_LABEL[x.method] || label(x.method) },
    { h: "Submitted", render: (x) => fmtDate(x.createdAt) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <DetailModal title="Verification details" onClose={close} rows={[
            ["Logo", x.logo
              ? <img key="logo" src={x.logo} alt={`${x.name} logo`} style={{ maxWidth: 120, maxHeight: 80, objectFit: "contain" }} />
              : "—"],
            ["Company", x.name], ["HR", `${x.hrName || "—"} (${x.hrEmail || "—"})`],
            ["Website", x.website || "—"], ["State", x.state || "—"],
            ["GSTIN", x.gstin || "—"], ["Udyam number", x.udyam || "—"],
            ["PAN in GSTIN", x.checks?.gstin?.pan || "—"],
            ["PAN holder type", x.checks?.gstin?.panHolder || "—"],
            ["Checked by", METHOD_LABEL[x.method] || label(x.method)],
            ["Status", <Badge key="s" value={x.status} />],
            ["Reason", x.note || "—"],
            ["Reviewed", x.reviewedAt ? `${x.reviewedBy || "Admin"}, ${fmtDateTime(x.reviewedAt)}` : "—"]
          ]} />
        ))}>View</ActionButton>
        {x.udyam && (
          <ActionButton onClick={() => copyAndOpen(ctx, x.udyam, UDYAM_PORTAL)}>Check Udyam</ActionButton>
        )}
        {x.gstin && (
          <ActionButton onClick={() => copyAndOpen(ctx, x.gstin, GST_PORTAL)}>Check GST</ActionButton>
        )}
        {x.status !== "approved" && (
          <ActionButton onClick={() => approveCompany(ctx, x)}>Approve</ActionButton>
        )}
        {x.status !== "rejected" && (
          <ActionButton danger onClick={() => rejectCompany(ctx, x)}>Reject</ActionButton>
        )}
      </Actions>
    ) }
  ]
};
export const HireVerificationsView = () => <ListPage cfg={verificationsCfg} />;

/* ---------- HR users ---------- */

const HIRE_ROLES = [
  ["recruiter", "Recruiter"], ["company_admin", "Company admin"],
  ["telecaller", "Telecaller"], ["candidate", "Candidate"], ["admin", "Admin"]
];

async function deleteHireUser(ctx, x) {
  const ok = await ctx.ui.confirm({
    title: "Delete this user?",
    message: `${x.name || x.email} will be permanently removed from the Ventrix Hire database. This cannot be undone.`,
    label: "Delete user", danger: true
  });
  if (!ok) return;
  mutate(ctx, () => api(`/admin/hire/users/${x.id}`, { method: "DELETE" }), "User deleted");
}

const usersCfg = {
  path: "/admin/hire/users", noun: "users", heading: "Ventrix Hire users",
  hint: "Every account on Ventrix Hire: recruiters, company admins and candidates.",
  emptyText: "Users appear here after they sign up on Ventrix Hire.",
  filters: [
    searchFilter("Search name, email or company", ["name", "email", "company"]),
    selectFilter("role", "Role", [["all", "All roles"], ...HIRE_ROLES], "role"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Users", num(r.length), "blue", "◉"],
    ["Recruiters", num(r.filter((x) => x.role === "recruiter").length), "purple", "▣"],
    ["Candidates", num(r.filter((x) => x.role === "candidate").length), "blue", "◉"],
    ["Companies", num(new Set(r.map((x) => x.company).filter(Boolean)).size), "green", "▣"]
  ],
  cols: (ctx) => [
    { h: "Name", render: (x) => <PersonCell name={x.name} email={x.email} /> },
    { h: "Role", render: (x) => label(x.role) },
    { h: "Company", render: (x) => x.company || "—" },
    { h: "Joined", render: (x) => fmtDate(x.createdAt) },
    { h: "Actions", render: (x) => (
      <Actions>
        {x.role !== "admin" && (
          <ActionButton danger onClick={() => deleteHireUser(ctx, x)}>Delete</ActionButton>
        )}
      </Actions>
    ) }
  ]
};
export const HireUsersView = () => <ListPage cfg={usersCfg} />;

/* ---------- Subscriptions ---------- */

const SUB_STATUS = [["active", "Active"], ["pending", "Pending"], ["cancelled", "Cancelled"], ["expired", "Expired"]];

const dateInput = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "";
};

async function changeSubscriptionPlan(ctx, x) {
  let plans = [];
  try {
    const data = await api("/admin/hire/plans");
    plans = data.items || [];
  } catch (error) {
    ctx.ui.toast(error.message, "error");
    return;
  }
  if (!plans.length) {
    ctx.ui.toast("Create a plan first.", "error");
    return;
  }
  ctx.open((close) => (
    <FormModal
      title={`Change plan for ${x.company || "this company"}`}
      submit="Save" onClose={close}
      intro="The company moves to the new plan straight away. No payment is taken or refunded."
      values={{
        planId: String(plans.find((p) => p.name === x.plan)?.id || plans[0].id),
        endsAt: dateInput(x.endsAt),
        status: x.status
      }}
      fields={[
        { name: "planId", label: "Plan", type: "select", full: true,
          options: plans.map((p) => [String(p.id), `${p.name} · ${rupees(p.price, p.currency)} / ${p.billing || "month"}`]) },
        { name: "endsAt", label: "Plan ends on", type: "date" },
        { name: "status", label: "Status", type: "select", options: SUB_STATUS }
      ]}
      onSubmit={async (d) => {
        await api(`/admin/hire/subscriptions/${x.id}`, {
          method: "PATCH",
          body: {
            planId: Number(d.planId),
            status: d.status,
            ...(d.endsAt ? { endsAt: `${d.endsAt}T23:59:59+05:30` } : {})
          }
        });
        ctx.ui.toast("Plan changed");
        await ctx.reload(true);
      }}
    />
  ));
}

const subscriptionsCfg = {
  path: "/admin/hire/subscriptions", noun: "subscriptions", heading: "Plan subscriptions",
  hint: "Which plan each company is on, and until when.",
  emptyText: "Subscriptions appear here when a company picks a plan.",
  filters: [
    searchFilter("Search company or plan", ["company", "plan"]),
    statusFilter(SUB_STATUS),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Subscriptions", num(r.length), "blue", "▤"],
    ["Active", num(r.filter((x) => x.status === "active").length), "green", "✓"],
    ["Cancelled", num(r.filter((x) => x.status === "cancelled").length), "orange", "✕"],
    ["Expired", num(r.filter((x) => x.status === "expired").length), "red", "◷"]
  ],
  cols: (ctx) => [
    { h: "Company", render: (x) => <strong>{x.company || "—"}</strong> },
    { h: "Plan", render: (x) => (
      <>
        <span>{x.plan || "—"}</span>
        <small>{rupees(x.price, x.currency)}{x.billing ? ` / ${x.billing}` : ""}</small>
      </>
    ) },
    { h: "Started", render: (x) => fmtDate(x.startsAt) },
    { h: "Ends", render: (x) => fmtDate(x.endsAt) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => changeSubscriptionPlan(ctx, x)}>Change plan</ActionButton>
        {x.status === "active" ? (
          <ActionButton danger onClick={() => setStatus(ctx, {
            path: `/admin/hire/subscriptions/${x.id}`, name: `${x.company}'s ${x.plan} plan`,
            from: x.status, to: "cancelled", danger: true
          })}>Cancel</ActionButton>
        ) : (
          <ActionButton onClick={() => setStatus(ctx, {
            path: `/admin/hire/subscriptions/${x.id}`, name: `${x.company}'s ${x.plan} plan`,
            from: x.status, to: "active"
          })}>Activate</ActionButton>
        )}
      </Actions>
    ) }
  ]
};
export const HireSubscriptionsView = () => <ListPage cfg={subscriptionsCfg} />;

/* ---------- Payments ---------- */

const PAY_STATUS = [["paid", "Paid"], ["pending", "Pending"], ["failed", "Failed"], ["refunded", "Refunded"]];

const paymentsCfg = {
  path: "/admin/hire/payments", noun: "payments", heading: "Payments",
  hint: "Plan payments made through Razorpay (latest 100).",
  emptyText: "Payments appear here when a company buys a plan.",
  filters: [
    searchFilter("Search company, plan or payment ID", ["company", "plan", "paymentId", "orderId"]),
    statusFilter(PAY_STATUS),
    rangeFilter("createdAt")
  ],
  stats: (r) => {
    const paid = r.filter((x) => x.status === "paid");
    return [
      ["Payments", num(r.length), "blue", "▤"],
      ["Paid", num(paid.length), "green", "✓"],
      ["Collected", rupees(paid.reduce((t, x) => t + x.amount, 0)), "green", "₹", "before Razorpay fees"],
      ["Failed", num(r.filter((x) => x.status === "failed").length), "red", "✕"]
    ];
  },
  cols: (ctx) => [
    { h: "Company", render: (x) => <PersonCell name={x.company} email={x.companyEmail} /> },
    { h: "Plan", render: (x) => x.plan || "—" },
    { h: "Amount", render: (x) => rupees(x.amount, x.currency) },
    { h: "Method", render: (x) => (x.method ? label(x.method) : "—") },
    { h: "Date", render: (x) => fmtDateTime(x.createdAt) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <DetailModal title="Payment details" onClose={close} rows={[
            ["Company", x.company || "—"], ["Email", x.companyEmail || "—"], ["Plan", x.plan || "—"],
            ["Amount", rupees(x.amount, x.currency)], ["Status", <Badge key="s" value={x.status} />],
            ["Provider", label(x.provider)], ["Method", x.method ? label(x.method) : "—"],
            ["Razorpay payment ID", x.paymentId || "—"], ["Razorpay order ID", x.orderId || "—"],
            ["Date", fmtDateTime(x.createdAt)]
          ]} />
        ))}>View</ActionButton>
      </Actions>
    ) }
  ]
};
export const HirePaymentsView = () => <ListPage cfg={paymentsCfg} />;

/* ---------- Plans ---------- */

const limit = (n) => (n === -1 || n === null || n === undefined ? "Unlimited" : num(n));

// An offer runs from now until offerEndsAt; after that the normal price applies.
const offerRunning = (x) =>
  x.offerPrice !== null && x.offerPrice !== undefined && x.offerEndsAt &&
  new Date(x.offerEndsAt).getTime() > Date.now() && Number(x.offerPrice) < Number(x.price);

const offerEndLabel = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })
    : "—";
};

// Date input value (YYYY-MM-DD) in India time.
const istDateInput = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10)
    : "";
};

const plansCfg = {
  path: "/admin/hire/plans", noun: "plans", heading: "Plans",
  hint: "Subscription plans companies can buy on Ventrix Hire.",
  headerBtn: "Add plan",
  onHeader: (ctx) => editPlan(ctx, null),
  emptyText: "No plans have been created yet.",
  filters: [searchFilter("Search plan", ["name", "slug"])],
  stats: (r) => [
    ["Plans", num(r.length), "blue", "▤"],
    ["Active", num(r.filter((x) => x.status === "active").length), "green", "✓"]
  ],
  cols: (ctx) => [
    { h: "Plan", render: (x) => <PersonCell name={x.name} email={x.slug} /> },
    { h: "Price", render: (x) => {
      const per = x.billing ? ` / ${x.billing}` : "";
      if (!offerRunning(x)) return `${rupees(x.price, x.currency)}${per}`;
      return (
        <>
          {rupees(x.offerPrice, x.currency)}{per}
          <small>until {offerEndLabel(x.offerEndsAt)}, then {rupees(x.price, x.currency)}</small>
        </>
      );
    } },
    { h: "Offer", render: (x) =>
      x.offerPrice === null || x.offerPrice === undefined
        ? "No offer"
        : offerRunning(x)
          ? <Badge value="active" />
          : `Ended ${offerEndLabel(x.offerEndsAt)}` },
    { h: "Active jobs", render: (x) => limit(x.maxJobs) },
    { h: "HR users", render: (x) => limit(x.maxUsers) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => editPlan(ctx, x)}>Edit</ActionButton>
      </Actions>
    ) }
  ]
};
export const HirePlansView = () => <ListPage cfg={plansCfg} />;

// Add a plan (x = null) or edit one.
function editPlan(ctx, x) {
  const isNew = !x;
  ctx.open((close) => (
    <FormModal
      title={isNew ? "Add plan" : `Edit ${x.name}`} submit="Save plan" onClose={close}
      intro={
        "A new price applies to the next payment. Companies that already paid keep their current period. " +
        "Set an offer price and the date it ends: companies pay the offer price until then, and the normal price from that date."
      }
      values={{
        name: x?.name || "",
        price: x?.price ?? "",
        offerPrice: x?.offerPrice ?? "",
        offerEndsAt: istDateInput(x?.offerEndsAt),
        billing: x?.billing || "monthly",
        maxJobs: x?.maxJobs ?? -1,
        maxUsers: x?.maxUsers ?? -1,
        status: x?.status || "active",
        description: x?.description || "",
        features: (x?.features || []).join("\n")
      }}
      fields={[
        { name: "name", label: "Plan name", required: true, maxLength: 100 },
        { name: "price", label: "Normal price (₹)", type: "number", required: true, min: 0, step: "0.01" },
        { name: "offerPrice", label: "Offer price (₹, empty = no offer)", type: "number", min: 0, step: "0.01", ph: "No offer" },
        { name: "offerEndsAt", label: "Offer ends on (normal price from this date)", type: "date" },
        { name: "billing", label: "Billing", type: "select", options: [["monthly", "Monthly"], ["yearly", "Yearly"]] },
        { name: "status", label: "Status", type: "select", options: [["active", "Active (on sale)"], ["inactive", "Inactive (hidden)"]] },
        { name: "maxJobs", label: "Active jobs limit (-1 = unlimited)", type: "number", min: -1, step: "1" },
        { name: "maxUsers", label: "HR users limit (-1 = unlimited)", type: "number", min: -1, step: "1" },
        { name: "description", label: "Description", type: "textarea", full: true, max: 1000 },
        { name: "features", label: "Features (one per line)", type: "textarea", full: true, max: 4000 }
      ]}
      onSubmit={async (d) => {
        const hasOffer = d.offerPrice !== "" && d.offerPrice !== null;
        if (hasOffer && !d.offerEndsAt) throw new Error("Choose the date the offer ends.");
        if (hasOffer && Number(d.offerPrice) >= Number(d.price)) {
          throw new Error("The offer price must be lower than the normal price.");
        }
        const body = {
          ...d,
          price: Number(d.price),
          offerPrice: hasOffer ? Number(d.offerPrice) : null,
          offerEndsAt: hasOffer ? `${d.offerEndsAt}T00:00:00+05:30` : null,
          features: d.features.split("\n").map((f) => f.trim()).filter(Boolean)
        };
        if (isNew && !hasOffer) delete body.offerPrice;
        await api(isNew ? "/admin/hire/plans" : `/admin/hire/plans/${x.id}`, {
          method: isNew ? "POST" : "PATCH",
          body
        });
        ctx.ui.toast(isNew ? "Plan added" : "Plan saved");
        await ctx.reload(true);
      }}
    />
  ));
}

/* ---------- Support ---------- */

const TICKET_STATUS = [
  ["new", "New"], ["contacted", "Replied"], ["follow_up", "Follow up"], ["closed", "Closed"]
];
const ticketStatusLabel = (v) => (TICKET_STATUS.find(([k]) => k === v) || [v, label(v)])[1];

// Reply to a ticket: the message is emailed to the customer and kept on the ticket.
function replyToTicket(ctx, x, base = "/admin/hire/support") {
  ctx.open((close) => (
    <FormModal
      title={`Reply to ${x.ticket}`} submit="Send reply" onClose={close}
      intro={
        <>
          <strong>{x.subject}</strong>
          <div style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{x.description}</div>
          <small>From {x.name || "—"} · {x.email}{x.company ? ` · ${x.company}` : ""}</small>
          {x.reply && (
            <div style={{ whiteSpace: "pre-wrap", marginTop: 10 }}>
              <small><strong>Earlier replies</strong></small>
              <div><small>{x.reply}</small></div>
            </div>
          )}
        </>
      }
      values={{ status: x.status === "new" ? "contacted" : x.status }}
      fields={[
        { name: "message", label: `Your reply (emailed to ${x.email})`, type: "textarea", full: true, required: true, max: 5000 },
        { name: "status", label: "Ticket status after replying", type: "select", options: TICKET_STATUS.filter(([v]) => v !== "new") }
      ]}
      onSubmit={async (d) => {
        await api(`${base}/${x.id}/reply`, { method: "POST", body: d });
        ctx.ui.toast("Reply sent");
        await ctx.reload(true);
      }}
    />
  ));
}

// One ticket list for both apps: Ventrix Hire (companies) and the job portal
// (job seekers). Only the API path and the wording differ.
const supportCfg = ({ path, app, hint, emptyText }) => ({
  path, noun: "tickets", heading: "Support tickets",
  hint,
  emptyText,
  filters: [
    searchFilter("Search ticket, subject, name or email", ["ticket", "subject", "name", "email", "company"]),
    statusFilter(TICKET_STATUS),
    selectFilter("priority", "Priority", [["all", "All priorities"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]], "priority"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Tickets", num(r.length), "blue", "▤"],
    ["New", num(r.filter((x) => x.status === "new").length), "orange", "◷", "waiting for a reply"],
    ["Replied", num(r.filter((x) => x.status === "contacted" || x.status === "follow_up").length), "blue", "↻"],
    ["High priority", num(r.filter((x) => x.priority === "high" && x.status !== "closed").length), "red", "!", "not closed"]
  ],
  cols: (ctx) => [
    { h: "Ticket", render: (x) => <PersonCell name={x.subject} email={x.ticket} /> },
    { h: "From", render: (x) => <PersonCell name={x.name || "—"} email={x.email} /> },
    { h: "Priority", render: (x) => label(x.priority) },
    { h: "Created", render: (x) => fmtDate(x.createdAt) },
    { h: "Status", render: (x) => <Badge value={x.status === "new" ? "pending" : x.status === "closed" ? "resolved" : "active"} text={ticketStatusLabel(x.status)} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <DetailModal title={`Ticket ${x.ticket}`} onClose={close} rows={[
            ["Subject", x.subject], ["From", `${x.name || "—"} · ${x.email}`], ["Phone", x.phone || "—"],
            ["Company", x.company || "—"], ["Category", x.category || "—"], ["Department", x.department || "—"],
            ["Priority", label(x.priority)], ["Status", ticketStatusLabel(x.status)],
            ["Created", fmtDateTime(x.createdAt)],
            ["Message", <span key="m" style={{ whiteSpace: "pre-wrap" }}>{x.description || "—"}</span>],
            ["Replies", <span key="r" style={{ whiteSpace: "pre-wrap" }}>{x.reply || "No reply yet"}</span>]
          ]} />
        ))}>View</ActionButton>
        <ActionButton onClick={() => replyToTicket(ctx, x, path)}>Reply</ActionButton>
        {x.status !== "closed" ? (
          <ActionButton onClick={() => setStatus(ctx, {
            path: `${path}/${x.id}`, name: `Ticket ${x.ticket}`, from: x.status, to: "closed", app
          })}>Close</ActionButton>
        ) : (
          <ActionButton onClick={() => setStatus(ctx, {
            path: `${path}/${x.id}`, name: `Ticket ${x.ticket}`, from: x.status, to: "follow_up", app
          })}>Reopen</ActionButton>
        )}
      </Actions>
    ) }
  ]
});

const hireSupportCfg = supportCfg({
  path: "/admin/hire/support", app: "Ventrix Hire",
  hint: "Tickets companies submit from Customer Support in Ventrix Hire. New tickets are also emailed to you.",
  emptyText: "Tickets appear here when a company contacts support."
});
export const HireSupportView = () => <ListPage cfg={hireSupportCfg} />;

const portalSupportCfg = supportCfg({
  path: "/admin/support", app: "the job portal",
  hint: "Tickets job seekers submit from Support tickets on the job portal. New tickets are also emailed to you, and your replies are emailed to the job seeker.",
  emptyText: "Tickets appear here when a job seeker submits one."
});
export const PortalSupportView = () => <ListPage cfg={portalSupportCfg} />;

/* ---------- Jobs ---------- */

async function deleteHireJob(ctx, x) {
  const ok = await ctx.ui.confirm({
    title: "Delete this job?",
    message:
      `"${x.title}" from ${x.company || "this company"} will be permanently removed from Ventrix Hire` +
      (x.applications ? `, with its ${x.applications} application${x.applications === 1 ? "" : "s"} and interviews` : "") +
      ". It also disappears from the Job Portal on its next sync. This cannot be undone.",
    label: "Delete job", danger: true
  });
  if (!ok) return;
  mutate(ctx, () => api(`/admin/hire/jobs/${x.id}`, { method: "DELETE" }), "Job deleted");
}

const HIRE_JOB_STATUS = [["active", "Active"], ["draft", "Draft"], ["closed", "Closed"]];

const jobsCfg = {
  path: "/admin/hire/jobs", noun: "jobs", heading: "Jobs on Ventrix Hire",
  hint: "Every job companies have posted. Deleting a job also removes its applications.",
  emptyText: "Jobs appear here when companies post them.",
  filters: [
    searchFilter("Search job, company or location", ["title", "company", "location", "department"]),
    statusFilter(HIRE_JOB_STATUS),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Jobs", num(r.length), "blue", "▤"],
    ["Active", num(r.filter((x) => x.status === "active").length), "green", "✓"],
    ["Applications", num(r.reduce((t, x) => t + (x.applications || 0), 0)), "orange", "◉"]
  ],
  cols: (ctx) => [
    { h: "Job", render: (x) => <PersonCell name={x.title} email={x.department} /> },
    { h: "Company", render: (x) => <PersonCell name={x.company || "—"} email={x.companyEmail} /> },
    { h: "Location", render: (x) => x.location || "—" },
    { h: "Applications", render: (x) => num(x.applications) },
    { h: "Posted", render: (x) => fmtDate(x.createdAt) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton danger onClick={() => deleteHireJob(ctx, x)}>Delete</ActionButton>
      </Actions>
    ) }
  ]
};
export const HireJobsView = () => <ListPage cfg={jobsCfg} />;
