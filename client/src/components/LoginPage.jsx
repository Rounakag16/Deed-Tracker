import { useState } from "react";
import { api } from "../api";

const inputCls =
  "w-full border border-border-strong bg-canvas text-ink placeholder:text-ink-faint rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-verdigris focus:ring-1 focus:ring-verdigris transition-colors";

export default function LoginPage({ onSignedIn, onBack, notice }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { user } = await api.login(username.trim(), password);
      setPassword("");
      onSignedIn(user);
    } catch (err) {
      setError(err.message || "Sign-in failed");
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center px-4"
      style={{ backgroundImage: "radial-gradient(#2b323c 1px, transparent 1px)", backgroundSize: "26px 26px" }}
    >
      <div className="w-full max-w-sm animate-fade-in-up">
        <button onClick={onBack} className="text-sm text-ink-faint hover:text-ink-muted mb-6">
          ← Back
        </button>
        <div className="bg-surface border border-border-strong rounded-2xl shadow-2xl p-8 relative overflow-hidden">
          <div className="absolute left-0 top-6 bottom-6 w-1 rounded-r bg-brass" />
          <h1 className="font-serif text-2xl font-semibold mb-1">Sign in</h1>
          <p className="text-sm text-ink-muted mb-6">DeedTracker is restricted to authorised users.</p>

          {notice && !error && (
            <div className="mb-4 text-sm bg-brass/10 border border-brass/30 text-brass rounded-lg px-3 py-2">{notice}</div>
          )}
          {error && (
            <div role="alert" className="mb-4 text-sm bg-brick/10 border border-brick/30 text-brick rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <form onSubmit={submit} className="space-y-4" autoComplete="on">
            <div>
              <label htmlFor="dt-username" className="block text-xs font-medium text-ink-muted mb-1.5 uppercase tracking-wider">
                Username
              </label>
              <input
                id="dt-username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                className={inputCls}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="dt-password" className="block text-xs font-medium text-ink-muted mb-1.5 uppercase tracking-wider">
                Password
              </label>
              <input
                id="dt-password"
                name="password"
                type="password"
                autoComplete="current-password"
                className={inputCls}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-brass hover:bg-brass-soft text-canvas font-medium py-2.5 rounded-lg transition-colors active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
        <p className="text-xs text-ink-faint text-center mt-5 leading-relaxed">
          No account? Ask your administrator.
          <br />
          You'll need to sign in again after closing DeedTracker.
        </p>
      </div>
    </div>
  );
}
