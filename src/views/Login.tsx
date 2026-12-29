import { useState, type FormEvent } from "react";
import AppLoader from "@/components/shared/AppLoader";
import { useAuth } from "@/context/AuthContext";
import { Link } from "@/lib/router";
import API, { errorMessage } from "@/services/api";
import type { AuthUser } from "@/services/authStorage";
import AuthLayout from "@/views/auth/AuthLayout";
import PasswordInput from "@/views/auth/PasswordInput";

const Login = () => {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [eyesShut, setEyesShut] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await API.post<{ user: AuthUser; token: string }>("/auth/login", { identifier, password });
      login(data.user, data.token); // GuestRoute then opens the home page
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <AuthLayout eyesShut={eyesShut}>
      <h1>Sign in</h1>
      <p className="lg-lead">Use the email or phone number on your farm account.</p>
      {error && <p className="lg-error" role="alert">{error}</p>}

      <form className="lg-fields" onSubmit={submit}>
        <div className="lg-field">
          <label className="lg-label" htmlFor="identifier">Email or phone</label>
          <input
            id="identifier"
            className="lg-input"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={!!error}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
        </div>
        <div className="lg-field">
          <label className="lg-label" htmlFor="password">Password</label>
          <PasswordInput id="password" autoComplete="current-password" invalid={!!error} value={password} onChange={setPassword} onHiddenTyping={setEyesShut} />
          <Link to="/forgot-password" className="lg-link" style={{ justifySelf: "start" }}>Forgot your password?</Link>
        </div>
        <button className="lg-submit" type="submit" disabled={loading}>
          {loading ? <><AppLoader size={18} color="#fff" /> Signing in…</> : "Sign in"}
        </button>
      </form>

      <p className="lg-help">No account yet? The farm owner sets one up for you.</p>
    </AuthLayout>
  );
};

export default Login;
