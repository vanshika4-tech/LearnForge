import React, { useState } from "react";
import { api } from "../api/learnforge.js";
import Btn from "../components/Btn.jsx";

/** Login + signup in one component. mode is "login" or "signup". */
export default function Auth({ mode, setMode, onAuth }) {
  const [form, setForm] = useState({ name: "", email: "", pass: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const found = {};
    if (mode === "signup" && form.name.trim().length < 3) found.name = "Enter your full name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) found.email = "Enter a valid email address.";
    if (form.pass.length < 6) found.pass = "Password must be at least 6 characters.";
    if (mode === "signup" && form.confirm !== form.pass) found.confirm = "Passwords do not match.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      if (mode === "signup") {
        await api.signup(form.name, form.email, form.pass);
        setForm({ name: "", email: form.email, pass: "", confirm: "" });
        setNotice("Account created. Sign in with your email and password to continue.");
        setMode("login");
      } else {
        onAuth(await api.login(form.email, form.pass));
      }
    } catch (err) {
      setErrors({ server: err.message === "Failed to fetch" ? "Could not reach the server. Try again." : err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="pitch">
        <div className="row"><span className="dot">L</span><h2 style={{ fontSize: 22 }}>LearnForge</h2></div>
        <h1 style={{ fontSize: 30, marginTop: 28, lineHeight: 1.25, maxWidth: 420 }}>
          Your own notes and past papers, turned into lectures you can listen to.
        </h1>
        <ul className="flow">
          <li>Upload your class notes and previous year questions</li>
          <li>See which topics your papers keep coming back to</li>
          <li>Read a plain explanation, then hear the lecture</li>
          <li>Take a quiz on that topic and watch your progress</li>
        </ul>
      </div>

      <div className="pane">
        <div style={{ width: "100%", maxWidth: 380 }}>
          <div className="row" style={{ marginBottom: 22 }}>
            <span className="dot">L</span>
            <b style={{ fontFamily: "Sora, Inter, sans-serif", fontSize: 19 }}>LearnForge</b>
          </div>

          <h1 style={{ fontSize: 25 }}>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="muted" style={{ margin: "7px 0 22px" }}>
            {mode === "login"
              ? "Sign in to pick up where you left off."
              : "Start with one subject and its past papers."}
          </p>

          {notice && <p role="status">{notice}</p>}
          <form onSubmit={submit}>
          {mode === "signup" && (
            <label className="field">
              <span>Full name</span>
              <input value={form.name} onChange={set("name")} placeholder="Aarav Sharma" />
              {errors.name && <div className="err">{errors.name}</div>}
            </label>
          )}

          <label className="field">
            <span>College email</span>
            <input type="email" autoComplete="email" value={form.email} onChange={set("email")} placeholder="you@college.edu" />
            {errors.email && <div className="err">{errors.email}</div>}
          </label>

          <label className="field">
            <span>Password</span>
            <input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={form.pass} onChange={set("pass")} placeholder="••••••••" />
            {errors.pass && <div className="err">{errors.pass}</div>}
          </label>

          {mode === "signup" && (
            <label className="field">
              <span>Confirm password</span>
              <input type="password" value={form.confirm} onChange={set("confirm")} />
              {errors.confirm && <div className="err">{errors.confirm}</div>}
            </label>
          )}

          {mode === "login" && (
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 18, fontSize: 13.5 }}>
              <label className="row" style={{ gap: 7 }}>
                <input type="checkbox" style={{ width: "auto" }} /> Remember me
              </label>
              <span className="link" onClick={() => alert("Password reset is not wired up in this frontend build.")}>
                Forgot password?
              </span>
            </div>
          )}

          {errors.server && <p className="err" role="alert">{errors.server}</p>}
          <Btn type="submit" full disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
          </Btn>
          </form>

          <p className="muted" style={{ textAlign: "center", marginTop: 16, fontSize: 14 }}>
            {mode === "login" ? "New to LearnForge? " : "Already have an account? "}
            <button type="button" className="link" disabled={busy} onClick={() => {
              setErrors({});
              setNotice("");
              setForm({ ...form, pass: "", confirm: "" });
              setMode(mode === "login" ? "signup" : "login");
            }}>
              {mode === "login" ? "Create one" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
