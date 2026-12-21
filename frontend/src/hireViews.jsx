// Ventrix Hire (HR app) pages. Data comes from /admin/hire/*, which the admin
// API reads from Hire's own admin API.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./adminApi.js";
import {
  c, label, num, fmtDate, fmtDateTime,
  Badge, PersonCell, StatCards, ErrorBanner, DataTable, Actions, ActionButton, DetailModal
} from "./ui.jsx";
import { ListPage, mutate, searchFilter, selectFilter, rangeFilter } from "./views.jsx";

const rupees = (amount, currency = "INR") =>
  currency === "INR"
    ? `₹${Number(amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
    : `${currency} ${Number(amount || 0).toLocaleString("en-IN")}`;

const statusFilter = (opts) =>
  selectFilter("status", "Status", [["all", "All statuses"], ...opts], "status");

async function setStatus(ctx, { path, name, from, to, danger }) {
  const ok = await ctx.ui.confirm({
    title: `Change status to ${label(to)}?`,
    message: `${name} will change from ${label(from)} to ${label(to)} in Ventrix Hire.`,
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

/* ---------- HR users ---------- */

const HIRE_ROLES = [
  ["recruiter", "Recruiter"], ["company_admin", "Company admin"],
  ["candidate", "Candidate"], ["admin", "Admin"]
];

const usersCfg = {
  path: "/admin/hire/users", noun: "users", heading: "Ventrix Hire users",
  hint: "Recruiters and company admins, plus candidates who applied from the job portal.",
  emptyText: "Users appear here after they sign up on Ventrix Hire.",
  filters: [
    searchFilter("Search name, email or company", ["name", "email", "company"]),
    selectFilter("role", "Role", [["all", "All roles"], ...HIRE_ROLES], "role"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Users", num(r.length), "blue", "◉"],
    ["Recruiters", num(r.filter((x) => x.role === "recruiter").length), "purple", "▣"],
    ["Company admins", num(r.filter((x) => x.role === "company_admin").length), "blue", "◉"],
    ["Candidates", num(r.filter((x) => x.role === "candidate").length), "green", "◉", "from the job portal"]
  ],
  cols: () => [
    { h: "Name", render: (x) => <PersonCell name={x.name} email={x.email} /> },
    { h: "Role", render: (x) => label(x.role) },
    { h: "Company", render: (x) => x.company || "—" },
    { h: "Joined", render: (x) => fmtDate(x.createdAt) }
  ]
};
export const HireUsersView = () => <ListPage cfg={usersCfg} />;

/* ---------- Subscriptions ---------- */

const SUB_STATUS = [["active", "Active"], ["pending", "Pending"], ["cancelled", "Cancelled"], ["expired", "Expired"]];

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

const plansCfg = {
  path: "/admin/hire/plans", noun: "plans", heading: "Plans",
  hint: "Subscription plans companies can buy on Ventrix Hire.",
  emptyText: "No plans have been created yet.",
  filters: [searchFilter("Search plan", ["name", "slug"])],
  stats: (r) => [
    ["Plans", num(r.length), "blue", "▤"],
    ["Active", num(r.filter((x) => x.status === "active").length), "green", "✓"]
  ],
  cols: () => [
    { h: "Plan", render: (x) => <PersonCell name={x.name} email={x.slug} /> },
    { h: "Price", render: (x) => `${rupees(x.price, x.currency)}${x.billing ? ` / ${x.billing}` : ""}` },
    { h: "Active jobs", render: (x) => limit(x.maxJobs) },
    { h: "HR users", render: (x) => limit(x.maxUsers) },
    { h: "Status", render: (x) => <Badge value={x.status} /> }
  ]
};
export const HirePlansView = () => <ListPage cfg={plansCfg} />;

/* ---------- Support ---------- */

const TICKET_STATUS = [["open", "Open"], ["in_progress", "In progress"], ["resolved", "Resolved"]];

const supportCfg = {
  path: "/admin/hire/support", noun: "tickets", heading: "Support tickets",
  hint: "Help requests from companies using Ventrix Hire.",
  emptyText: "Tickets appear here when a company contacts support.",
  filters: [
    searchFilter("Search subject, company or email", ["subject", "company", "email"]),
    statusFilter(TICKET_STATUS),
    selectFilter("priority", "Priority", [["all", "All priorities"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]], "priority"),
    rangeFilter("createdAt")
  ],
  stats: (r) => [
    ["Tickets", num(r.length), "blue", "▤"],
    ["Open", num(r.filter((x) => x.status === "open").length), "orange", "◷"],
    ["In progress", num(r.filter((x) => x.status === "in_progress").length), "blue", "↻"],
    ["High priority", num(r.filter((x) => x.priority === "high" && x.status !== "resolved").length), "red", "!", "not resolved"]
  ],
  cols: (ctx) => [
    { h: "Subject", render: (x) => <PersonCell name={x.subject} email={x.company} /> },
    { h: "Contact", render: (x) => x.email || "—" },
    { h: "Priority", render: (x) => label(x.priority) },
    { h: "Created", render: (x) => fmtDate(x.createdAt) },
    { h: "Status", render: (x) => <Badge value={x.status} /> },
    { h: "Actions", render: (x) => (
      <Actions>
        <ActionButton onClick={() => ctx.open((close) => (
          <DetailModal title="Support ticket" onClose={close} rows={[
            ["Subject", x.subject], ["Company", x.company || "—"], ["Contact", x.email || "—"],
            ["Priority", label(x.priority)], ["Status", label(x.status)],
            ["Created", fmtDateTime(x.createdAt)],
            ["Message", <span key="m" style={{ whiteSpace: "pre-wrap" }}>{x.description || "—"}</span>]
          ]} />
        ))}>View</ActionButton>
        {TICKET_STATUS.filter(([v]) => v !== x.status).map(([v, text]) => (
          <ActionButton key={v} onClick={() => setStatus(ctx, {
            path: `/admin/hire/support/${x.id}`, name: `"${x.subject}"`, from: x.status, to: v
          })}>{text}</ActionButton>
        ))}
      </Actions>
    ) }
  ]
};
export const HireSupportView = () => <ListPage cfg={supportCfg} />;
