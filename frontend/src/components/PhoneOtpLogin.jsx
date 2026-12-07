import { useEffect, useState } from "react";
import { resolveStudentLoginIdentifier } from "../utils/studentIdAuth.js";
import { PasswordVisibilityInput } from "./PasswordVisibilityInput.jsx";
import "./PhoneOtpLogin.css";

export function PhoneOtpLogin({
  onStudentIdPasswordLogin,
  onPhonePasswordLogin,
  onEmailPasswordLogin,
  onSignup,
  onGoogleAuth,
}) {
  const [loginMethod, setLoginMethod] = useState("student");
  const [studentIdentifier, setStudentIdentifier] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!error) return undefined;
    const timeoutId = window.setTimeout(() => setError(""), 5000);
    return () => window.clearTimeout(timeoutId);
  }, [error]);

  const signInWithStudentPassword = async (event) => {
    event.preventDefault();
    const loginIdentifier = resolveStudentLoginIdentifier(studentIdentifier);
    if (!loginIdentifier || !password) {
      setError("Enter a valid Student ID or phone number and password.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = loginIdentifier.type === "student-id"
        ? await onStudentIdPasswordLogin?.({
          studentId: loginIdentifier.value,
          password,
        })
        : await onPhonePasswordLogin?.({
          phone: loginIdentifier.value,
          password,
        });
      if (!result?.ok) {
        setError(result?.error || "Student ID, phone number, or password is incorrect.");
      }
    } catch (loginError) {
      setError(loginError instanceof Error
        ? loginError.message
        : "Sign-in could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const signInWithEmailPassword = async (event) => {
    event.preventDefault();
    if (!emailInput.trim() || !password) {
      setError("Enter your email address and password.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await onEmailPasswordLogin?.({
        email: emailInput.trim(),
        password,
      });
      if (!result?.ok) {
        setError(result?.error || "Email or password is incorrect.");
      }
    } catch (loginError) {
      setError(loginError instanceof Error
        ? loginError.message
        : "Sign-in could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const startGoogleAuth = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await onGoogleAuth?.();
      if (!result?.ok) {
        setError(result?.error || "Google sign-in could not be started.");
      }
    } catch (googleError) {
      setError(googleError instanceof Error
        ? googleError.message
        : "Google sign-in could not be started.");
    } finally {
      setLoading(false);
    }
  };

  const selectLoginMethod = (method) => {
    setLoginMethod(method);
    setPassword("");
    setError("");
  };

  return (
    <section className="phone-otp-panel">
      <header className="phone-otp-heading">
        <h2>{loginMethod === "email" ? "Admin sign in" : "Sign in"}</h2>
        <div className="phone-otp-method-switch" role="group" aria-label="Sign-in method">
          {[
            ["student", "Student ID / phone"],
            ["email", "Admin email"],
          ].map(([method, label]) => (
            <button
              type="button"
              key={method}
              className={loginMethod === method ? "active" : ""}
              aria-pressed={loginMethod === method}
              onClick={() => selectLoginMethod(method)}
              disabled={loading}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      {error && (
        <p className="alert alert-danger phone-otp-error" role="alert">
          <strong>CampusGhana</strong>
          <span>{error}</span>
        </p>
      )}
      {loginMethod === "student" ? (
        <form className="phone-otp-form" onSubmit={signInWithStudentPassword} noValidate>
          <label className="student-id-login-field">
            <span>Student ID or phone number</span>
            <input
              type="text"
              value={studentIdentifier}
              onChange={(event) => {
                setStudentIdentifier(event.target.value);
                setError("");
              }}
              autoComplete="username"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Student ID or phone number"
              required
              disabled={loading}
            />
          </label>
          <p className="student-login-hint">For international numbers, include the + country code.</p>
          <label className="student-id-login-field">
            <span>Password</span>
            <PasswordVisibilityInput
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              autoComplete="current-password"
              required
              disabled={loading}
            />
          </label>
          <button
            className="btn-primary phone-otp-submit"
            type="submit"
            disabled={loading || (!onStudentIdPasswordLogin && !onPhonePasswordLogin)}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      ) : (
        <form className="phone-otp-form" onSubmit={signInWithEmailPassword} noValidate>
          <label className="student-id-login-field">
            <span>Email address</span>
            <input
              type="email"
              value={emailInput}
              onChange={(event) => {
                setEmailInput(event.target.value);
                setError("");
              }}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              required
              disabled={loading}
            />
          </label>
          <label className="student-id-login-field">
            <span>Password</span>
            <PasswordVisibilityInput
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError("");
              }}
              autoComplete="current-password"
              required
              disabled={loading}
            />
          </label>
          <button
            className="btn-primary phone-otp-submit"
            type="submit"
            disabled={loading || !onEmailPasswordLogin}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      )}
      <>
        <div className="phone-otp-divider"><span>or</span></div>
        <button
          className="google-auth-button"
          type="button"
          onClick={startGoogleAuth}
          disabled={loading || !onGoogleAuth}
        >
          <svg className="gmail-auth-icon" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.143 4.143 0 0 1-1.796 2.717v2.258h2.909c1.702-1.567 2.683-3.874 2.683-6.615z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.909-2.258c-.806.54-1.835.861-3.047.861-2.345 0-4.329-1.583-5.04-3.714H.957v2.332A9 9 0 0 0 9 18z" />
            <path fill="#FBBC05" d="M3.96 10.709A5.42 5.42 0 0 1 3.682 9c0-.592.102-1.169.278-1.709V4.959H.957A9 9 0 0 0 0 9c0 1.452.347 2.827.957 4.041l3.003-2.332z" />
            <path fill="#EA4335" d="M9 3.58c1.322 0 2.508.454 3.44 1.344l2.581-2.581C13.463.892 11.426 0 9 0A9 9 0 0 0 .957 4.959L3.96 7.291C4.671 5.16 6.655 3.58 9 3.58z" />
          </svg>
          Continue with Gmail
        </button>
        <button
          className="phone-otp-create-account"
          type="button"
          onClick={onSignup}
          disabled={loading}
        >
          New to CampusGhana? <strong>Create an account</strong>
        </button>
      </>
    </section>
  );
}
