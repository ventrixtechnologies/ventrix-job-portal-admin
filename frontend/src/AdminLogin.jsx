import { useState } from "react";
import { publicPost, saveSession } from "./adminApi.js";
import { c } from "./ui.jsx";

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

export default function AdminLogin({ onLoggedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await publicPost("/admin/auth/login", {
        email: email.trim(),
        password
      });
      if (!result.token || !result.user || String(result.user.role).toUpperCase() !== "ADMIN") {
        throw new Error("Administrator authentication failed. Please try again.");
      }
      saveSession(result.token, result.user);
      onLoggedIn(result.user);
    } catch (ex) {
      setError(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={c("login-page")}>
      <form className={c("login-card")} onSubmit={submit}>
        <Logo />
        <h1>Admin login</h1>
        <p className={c("sub")}>Only authorised administrators can sign in.</p>
        <label className={c("field")}>
          <span>Admin email</span>
          <input
            className={c("input")} type="email" required autoComplete="username"
            placeholder="admin@yourcompany.com" value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className={c("field")}>
          <span>Password</span>
          <div className={c("pw")}>
            <input
              className={c("input")} type={showPassword ? "text" : "password"} required
              autoComplete="current-password" placeholder="Enter your password"
              value={password} onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button" className={c("pw-btn")} onClick={() => setShowPassword((s) => !s)}
              aria-label="Show or hide password"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        {error && <div className={c("form-error")} role="alert">{error}</div>}
        <button className={c("btn btn-primary btn-block")} type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <p className={c("login-note")}>Restricted area. Authorised administrators only.</p>
      </form>
    </div>
  );
}
