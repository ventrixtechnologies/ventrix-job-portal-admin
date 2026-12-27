import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState
} from "react";
import { api } from "./adminApi.js";

/* ---------- helpers ---------- */

// Every admin class name is prefixed with "va-" (see Admin.css).
export const c = (names) =>
  names.split(" ").filter(Boolean).map((n) => `va-${n}`).join(" ");

export const label = (v) => {
  const s = String(v || "").replace(/[-_]/g, " ");
  return s ? s[0].toUpperCase() + s.slice(1) : "—";
};
export const num = (n) => Number(n || 0).toLocaleString("en-IN");

export const fmtDate = (v) => {
  const d = new Date(v);
  return !v || isNaN(d)
    ? "—"
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};
export const fmtDateTime = (v) => {
  const d = new Date(v);
  return !v || isNaN(d)
    ? "—"
    : d.toLocaleString("en-IN", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
};
export const initials = (name) =>
  String(name || "A").trim().split(/\s+/).slice(0, 2)
    .map((p) => (p[0] || "").toUpperCase()).join("") || "A";

export function inRange(value, range) {
  if (!range || range === "all") return true;
  const d = new Date(value);
  if (isNaN(d)) return false;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === "today") return d >= start && d < new Date(start.getTime() + 864e5);
  return d >= new Date(start.getTime() - (Number(range) - 1) * 864e5) && d <= now;
}

/* ---------- toasts + confirm dialog ---------- */

const UIContext = createContext(null);
export const useAdminUI = () => useContext(UIContext);

export function AdminUIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const nextId = useRef(1);

  const toast = useCallback((message, tone) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 3500);
  }, []);

  const confirm = useCallback(
    (options) => new Promise((resolve) => setDialog({ ...options, resolve })),
    []
  );

  const answer = (value) => {
    dialog.resolve(value);
    setDialog(null);
  };

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <UIContext.Provider value={value}>
      {children}
      {dialog && (
        <Modal
          title={dialog.title}
          onClose={() => answer(false)}
          footer={
            <>
              <button className={c("btn btn-light")} type="button" onClick={() => answer(false)}>
                Cancel
              </button>
              <button
                className={c(dialog.danger ? "btn btn-danger" : "btn btn-primary")}
                type="button"
                onClick={() => answer(true)}
              >
                {dialog.label || "Confirm"}
              </button>
            </>
          }
        >
          <p>{dialog.message}</p>
        </Modal>
      )}
      <div className={c("toast-stack")} aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role="status" className={c(t.tone === "error" ? "toast toast-error" : "toast")}>
            {t.message}
          </div>
        ))}
      </div>
    </UIContext.Provider>
  );
}

/* ---------- modal + forms ---------- */

export function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className={c("modal-backdrop")}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={c("modal")} role="dialog" aria-modal="true" aria-label={title}>
        <div className={c("modal-head")}>
          <h3>{title}</h3>
          <button className={c("icon-btn")} type="button" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className={c("modal-body")}>{children}</div>
        {footer && <div className={c("modal-foot")}>{footer}</div>}
      </div>
    </div>
  );
}

export function DetailList({ rows }) {
  return (
    <dl className={c("detail-list")}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DetailModal({ title, rows, onClose }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={<button className={c("btn btn-light")} type="button" onClick={onClose}>Close</button>}
    >
      <DetailList rows={rows} />
    </Modal>
  );
}

let formCounter = 0;

/**
 * fields: [{ name, label, type, required, options:[[value,label]], full, ph, def, min, max, step }]
 * onSubmit receives the trimmed string values and may throw to show an error toast.
 */
export function FormModal({ title, fields, values = {}, intro, submit = "Save", onSubmit, onClose }) {
  const { toast } = useAdminUI();
  const formId = useRef(`va-form-${++formCounter}`).current;
  const [form, setForm] = useState(() => {
    const initial = {};
    fields.forEach((f) => {
      const v = values[f.name] !== undefined ? values[f.name] : f.def;
      initial[f.name] = v === undefined || v === null ? "" : String(v);
      // A select always shows an option, so the form value must match it.
      if (f.type === "select" && !f.options.some(([value]) => value === initial[f.name])) {
        initial[f.name] = f.options.length ? f.options[0][0] : "";
      }
    });
    return initial;
  });
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) => setForm((s) => ({ ...s, [name]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const data = {};
    Object.keys(form).forEach((k) => { data[k] = form[k].trim(); });
    setBusy(true);
    try {
      await onSubmit(data);
      onClose();
    } catch (error) {
      toast(error.message, "error");
      setBusy(false);
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className={c("btn btn-light")} type="button" onClick={onClose}>Cancel</button>
          <button className={c("btn btn-primary")} type="submit" form={formId} disabled={busy}>
            {busy ? "Saving…" : submit}
          </button>
        </>
      }
    >
      {intro && <div className={c("intro")}>{intro}</div>}
      <form id={formId} className={c("form-grid")} onSubmit={handleSubmit}>
        {fields.map((f) => (
          <label key={f.name} className={c(f.full ? "field full" : "field")}>
            <span>{f.label}</span>
            {f.type === "select" ? (
              <select className={c("input")} value={form[f.name]} onChange={set(f.name)} required={f.required}>
                {f.options.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                className={c("input")} value={form[f.name]} onChange={set(f.name)}
                required={f.required} placeholder={f.ph} maxLength={f.max}
              />
            ) : (
              <input
                className={c("input")} type={f.type || "text"} value={form[f.name]}
                onChange={set(f.name)} required={f.required} placeholder={f.ph}
                min={f.min} step={f.step} maxLength={f.maxLength}
              />
            )}
          </label>
        ))}
      </form>
    </Modal>
  );
}

/* ---------- small display pieces ---------- */

const TONE = {
  active: "green", completed: "green", offered: "purple", shortlisted: "purple",
  pending: "orange", "under-review": "orange",
  rejected: "red", suspended: "red",
  closed: "gray", cancelled: "gray", withdrawn: "gray",
  applied: "blue", scheduled: "blue", interview: "blue",
  admin: "purple", hire: "purple",
  // Ventrix Hire statuses
  paid: "green", resolved: "green", open: "orange", in_progress: "blue",
  failed: "red", refunded: "gray", inactive: "red", expired: "gray",
  approved: "green"
};

export function Badge({ value, text }) {
  return (
    <span className={c(`status s-${TONE[String(value).toLowerCase()] || "gray"}`)}>
      {text || label(value)}
    </span>
  );
}

export function PersonCell({ name, email }) {
  return (
    <>
      <strong>{name}</strong>
      {email && <small>{email}</small>}
    </>
  );
}

// items: [label, value, tone, icon, note]
export function StatCards({ items, loading }) {
  return (
    <section className={c("stats-grid")}>
      {items.map(([name, value, tone, icon, note]) => (
        <article key={name} className={c("card stat-card")}>
          <div className={c(`stat-icon tone-${tone}`)}>{icon}</div>
          <h3>{loading ? <span className={c("skeleton")} /> : value}</h3>
          <p>{name}{note ? ` · ${note}` : ""}</p>
        </article>
      ))}
    </section>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className={c("error-banner")} role="alert">
      <span>{message}</span>
      {onRetry && (
        <button className={c("btn btn-light")} type="button" onClick={onRetry}>Try again</button>
      )}
    </div>
  );
}

/**
 * cols: [{ h: "Header", render: (row) => node }]
 * resetKey: when it changes the table returns to page 1.
 */
export function DataTable({ cols, rows, loading, empty, resetKey, pageSize = 8, onRowAction }) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const from = rows.length ? (current - 1) * pageSize : 0;
  const slice = rows.slice(from, from + pageSize);

  return (
    <>
      <div className={c("table-wrapper")}>
        <table>
          <thead>
            <tr>{cols.map((col) => <th key={col.h}>{col.h}</th>)}</tr>
          </thead>
          <tbody>
            {loading ? (
              [1, 2, 3, 4].map((n) => (
                <tr key={n}>
                  {cols.map((col) => (
                    <td key={col.h} data-label={col.h}><span className={c("skeleton")} /></td>
                  ))}
                </tr>
              ))
            ) : !rows.length ? (
              <tr className={c("empty-row")}>
                <td colSpan={cols.length}>
                  <div className={c("empty")}>
                    <strong>{empty.t}</strong>
                    <p>{empty.s}</p>
                  </div>
                </td>
              </tr>
            ) : (
              slice.map((row) => (
                <tr key={row.id}>
                  {cols.map((col) => (
                    <td key={col.h} data-label={col.h}>{col.render(row, onRowAction)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className={c("table-foot")}>
        <span>
          {rows.length ? `Showing ${from + 1}–${from + slice.length} of ${rows.length}` : "0 records"}
        </span>
        {pages > 1 && (
          <div className={c("pager")}>
            <button className={c("small-button")} type="button" disabled={current <= 1} onClick={() => setPage(current - 1)}>
              Previous
            </button>
            <span>Page {current} of {pages}</span>
            <button className={c("small-button")} type="button" disabled={current >= pages} onClick={() => setPage(current + 1)}>
              Next
            </button>
          </div>
        )}
      </div>
    </>
  );
}

export function ActionButton({ onClick, danger, children }) {
  return (
    <button className={c(danger ? "small-button danger-button" : "small-button")} type="button" onClick={onClick}>
      {children}
    </button>
  );
}
export const Actions = ({ children }) => <div className={c("action-buttons")}>{children}</div>;

/* ---------- data loading ---------- */

export function useAdminList(path) {
  const [state, setState] = useState({ rows: [], loading: true, error: "" });

  const load = useCallback(async (silent) => {
    if (!silent) setState((s) => ({ ...s, loading: true }));
    try {
      const data = await api(path);
      setState({ rows: data.items || [], loading: false, error: "" });
    } catch (error) {
      setState((s) => ({
        rows: silent ? s.rows : [], loading: false, error: error.message
      }));
    }
  }, [path]);

  useEffect(() => { load(); }, [load]);

  return { ...state, reload: load };
}
