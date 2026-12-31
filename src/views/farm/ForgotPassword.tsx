import { useState, type FormEvent } from "react";
import AppLoader from "@/components/shared/AppLoader";
import { Link } from "@/lib/router";
import { errorMessage, farmApi } from "@/services/api";
import { MIN_PASSWORD } from "@shared/schemas";
import AuthLayout from "@/views/auth/AuthLayout";
import PasswordInput from "@/views/auth/PasswordInput";

type Step = "email" | "code" | "password" | "done";

const ForgotPassword = () => {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [eyesShut, setEyesShut] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /** Sends one step to the server; moves on when it worked, explains when it didn't. */
  const send = async (path: string, body: object, next: Step) => {
    setError("");
    setLoading(true);
    try {
      await farmApi.post(`/auth/forgot-password/${path}`, { email, ...body });
      setStep(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const requestCode = () => {
    setCode("");
    return send("request", {}, "code");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === "email") return void requestCode();
    if (step === "code") return void send("verify", { code }, "password");
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    void send("reset", { code, newPassword: password }, "done");
  };

  const button = (label: string, busy: string) => (
    <button className="lg-submit" type="submit" disabled={loading}>
      {loading ? <><AppLoader size={18} color="#fff" /> {busy}</> : label}
    </button>
  );

  if (step === "done") {
    return (
      <AuthLayout>
        <h1>Password changed</h1>
        <p className="lg-lead">Sign in with your new password.</p>
        <Link to="/login?next=/farm" className="lg-submit" style={{ marginTop: 28 }}>Go to sign in</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout eyesShut={eyesShut}>
      <h1>{step === "password" ? "Choose a new password" : "Reset your password"}</h1>
      <p className="lg-lead">
        {step === "email" && "We'll email you a 6-digit code."}
        {step === "code" && <>If <b>{email}</b> has an account, a code is on its way. It works for 5 minutes.</>}
        {step === "password" && `At least ${MIN_PASSWORD} characters.`}
      </p>
      {error && <p className="lg-error" role="alert">{error}</p>}

      <form className="lg-fields" onSubmit={submit} key={step}>
        {step === "email" && (
          <div className="lg-field">
            <label className="lg-label" htmlFor="email">Email</label>
            <input id="email" type="email" className="lg-input" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        )}
        {step === "code" && (
          <div className="lg-field">
            <label className="lg-label" htmlFor="code">6-digit code</label>
            <input
              id="code" className="lg-input tnum" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" title="6 digits"
              autoFocus required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <button type="button" className="lg-link" style={{ justifySelf: "start" }} disabled={loading} onClick={() => void requestCode()}>Send a new code</button>
          </div>
        )}
        {step === "password" && (
          <div className="lg-field">
            <label className="lg-label" htmlFor="new-password">New password</label>
            <PasswordInput id="new-password" autoComplete="new-password" autoFocus value={password} onChange={setPassword} onHiddenTyping={setEyesShut} />
          </div>
        )}
        {step === "email" && button("Send code", "Sending…")}
        {step === "code" && button("Continue", "Checking…")}
        {step === "password" && button("Save password", "Saving…")}
      </form>
      <p className="lg-help"><Link to="/login?next=/farm" className="lg-link">Back to sign in</Link></p>
    </AuthLayout>
  );
};

export default ForgotPassword;
