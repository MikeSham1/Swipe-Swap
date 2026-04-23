import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../components/Toast";
import { api } from "../api";

function isUclaEmail(email) {
  return !email || email.endsWith("@g.ucla.edu") || email.endsWith("@ucla.edu");
}

export default function Login() {
  const [activeTab, setActiveTab] = useState("login");
  const [emailViolation, setEmailViolation] = useState(false);
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToast();

  if (isAuthenticated) {
    navigate("/listings", { replace: true });
    return null;
  }

  const from = location.state?.from?.pathname || "/listings";

  const noteBorder = emailViolation
    ? "1px solid var(--danger)"
    : "1px solid var(--border-subtle)";

  return (
    <>
      <section className="hero hero--compact hero--fullpage">
        <h1>Welcome to Bruin Swipe Swap</h1>
        <p>Login or create an account to start exchanging meal swipes</p>

        <div className="container container-small login-page-form">
          <div className="auth-tabs">
            <button
              className={`auth-tab ${activeTab === "login" ? "active" : ""}`}
              onClick={() => setActiveTab("login")}
            >
              Login
            </button>
            <button
              className={`auth-tab ${activeTab === "signup" ? "active" : ""}`}
              onClick={() => setActiveTab("signup")}
            >
              Sign Up
            </button>
          </div>

          {activeTab === "login" ? (
            <LoginForm onSuccess={(user, token) => { login(user, token); navigate(from, { replace: true }); }} showToast={showToast} onEmailViolation={setEmailViolation} />
          ) : (
            <RegisterForm onSuccess={(user, token) => { login(user, token); navigate("/listings", { replace: true }); }} showToast={showToast} onEmailViolation={setEmailViolation} />
          )}

          <div className="login-note" style={{ marginTop: "2rem", padding: "0.65rem 1.25rem", background: "var(--bg-surface)", borderRadius: "var(--radius-sm)", textAlign: "center", border: noteBorder, transition: "border-color 0.3s ease" }}>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: 0 }}>
              <strong style={{ color: emailViolation ? "var(--danger)" : "var(--ucla-gold)" }}>Note:</strong> You must use your UCLA email (@g.ucla.edu or @ucla.edu) to register.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

function LoginForm({ onSuccess, showToast, onEmailViolation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const clearError = () => {
    setError("");
    onEmailViolation?.(false);
  };

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    clearError();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (!e.currentTarget.checkValidity()) return;
    if (!isUclaEmail(email)) {
      onEmailViolation?.(true);
      setError("Please use a UCLA email address");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onSuccess(data.user, data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={submitted ? "was-submitted" : ""}>
      <div className="form-group">
        <label htmlFor="loginEmail">UCLA Email</label>
        <input type="email" id="loginEmail" placeholder="joebruin@g.ucla.edu" required value={email} onChange={handleEmailChange} />
      </div>
      <div className="form-group">
        <label htmlFor="loginPassword">Password</label>
        <input type="password" id="loginPassword" placeholder="Enter your password" required value={password} onChange={(e) => { setPassword(e.target.value); clearError(); }} />
      </div>
      {error && <p className="error-msg" style={{ display: "block" }}>{error}</p>}
      <button type="submit" className="btn btn-primary btn-block" disabled={loading || !!error}>
        {loading ? "Logging in..." : "Login"}
      </button>
    </form>
  );
}

function RegisterForm({ onSuccess, showToast, onEmailViolation }) {
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "", confirm: "", phone: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const set = (field) => (e) => {
    const val = e.target.value;
    setForm((f) => ({ ...f, [field]: val }));
    setError("");
    onEmailViolation?.(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (!e.currentTarget.checkValidity()) return;
    setError("");

    if (!isUclaEmail(form.email)) {
      onEmailViolation?.(true);
      setError("Please use a UCLA email address");
      return;
    }

    if (form.password !== form.confirm) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      const data = await api("/auth/register", {
        method: "POST",
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          password: form.password,
          phone: form.phone || undefined,
        }),
      });
      onSuccess(data.user, data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={submitted ? "was-submitted" : ""}>
      <div className="form-group">
        <label htmlFor="firstName">First Name *</label>
        <input type="text" id="firstName" placeholder="Joe" required value={form.firstName} onChange={set("firstName")} />
      </div>
      <div className="form-group">
        <label htmlFor="lastName">Last Name *</label>
        <input type="text" id="lastName" placeholder="Bruin" required value={form.lastName} onChange={set("lastName")} />
      </div>
      <div className="form-group">
        <label htmlFor="signupEmail">UCLA Email *</label>
        <input type="email" id="signupEmail" placeholder="joebruin@g.ucla.edu" required value={form.email} onChange={set("email")} />
        <small style={{ color: "var(--text-muted)", display: "block", marginTop: "0.3rem" }}>
          Use your @g.ucla.edu or @ucla.edu email
        </small>
      </div>
      <div className="form-group">
        <label htmlFor="signupPassword">Password *</label>
        <input type="password" id="signupPassword" placeholder="At least 8 characters" required minLength={8} value={form.password} onChange={set("password")} />
      </div>
      <div className="form-group">
        <label htmlFor="confirmPassword">Confirm Password *</label>
        <input type="password" id="confirmPassword" placeholder="Re-enter your password" required value={form.confirm} onChange={set("confirm")} />
      </div>
      <div className="form-group">
        <label htmlFor="phone">Phone Number (Optional)</label>
        <input type="tel" id="phone" placeholder="(310) 825-4321" value={form.phone} onChange={set("phone")} />
      </div>
      {error && <p className="error-msg" style={{ display: "block" }}>{error}</p>}
      <button type="submit" className="btn btn-primary btn-block" disabled={loading || !!error}>
        {loading ? "Creating account..." : "Create Account"}
      </button>
    </form>
  );
}
