import { useEffect, useState } from "react";
import { getValidInternationalPhone } from "../utils/internationalPhone.js";
import "./PhoneOtpLogin.css";

export function PhoneOtpLogin({
  onSendSignInOtp,
  onVerifySignInOtp,
  onSignup,
}) {
  const [stage, setStage] = useState("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [pendingPhone, setPendingPhone] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!error) return undefined;
    const timeoutId = window.setTimeout(() => setError(""), 5000);
    return () => window.clearTimeout(timeoutId);
  }, [error]);

  const sendCode = async (event) => {
    event.preventDefault();
    const phone = getValidInternationalPhone(phoneInput, "GH");
    if (!phone || !phone.startsWith("+233")) {
      setError("Enter a valid Ghanaian phone number.");
      return;
    }

    setError("");
    setStatus("");
    setLoading(true);
    try {
      const result = await onSendSignInOtp?.({ phone });
      if (!result?.ok) {
        if (result?.deliveryMayHaveOccurred) {
          setStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
        } else {
          setError(result?.error || "A sign-in code could not be sent.");
        }
        return;
      }
      setPendingPhone(phone);
      setCode("");
      setStatus("Verification code sent.");
      setStage("verify");
    } catch {
      setStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (event) => {
    event.preventDefault();
    const token = code.trim();
    if (!/^\d{6}$/.test(token)) {
      setError("Enter the six-digit verification code.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await onVerifySignInOtp?.({ phone: pendingPhone, token });
      if (!result?.ok) {
        setError(result?.error || "The verification code could not be confirmed.");
      }
    } catch (verifyError) {
      setError(verifyError instanceof Error
        ? verifyError.message
        : "The verification code could not be confirmed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setError("");
    setStatus("");
    setLoading(true);
    try {
      const result = await onSendSignInOtp?.({ phone: pendingPhone });
      if (!result?.ok) {
        if (result?.deliveryMayHaveOccurred) {
          setStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
        } else {
          setError(result?.error || "A new sign-in code could not be sent.");
        }
        return;
      }
      setCode("");
      setStatus("A new verification code was sent.");
    } catch {
      setStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="phone-otp-panel">
      <header className="phone-otp-heading">
        <h2>{stage === "verify" ? "Verify your phone" : "Sign in with phone"}</h2>
        {stage === "verify" && (
          <>
            <p>Enter the six-digit code sent to {pendingPhone}.</p>
          </>
        )}
      </header>
      {status && <p className="phone-otp-status" role="status">{status}</p>}
      {error && (
        <p className="alert alert-danger phone-otp-error" role="alert">
          <strong>CampusGhana</strong>
          <span>{error}</span>
        </p>
      )}
      {stage === "phone" ? (
        <form className="phone-otp-form" onSubmit={sendCode} noValidate>
          <label className="phone-otp-field">
            <span>Ghana phone number</span>
            <input
              type="tel"
              value={phoneInput}
              onChange={(event) => {
                setPhoneInput(event.target.value);
                setError("");
              }}
              autoComplete="tel"
              inputMode="tel"
              placeholder="024 123 4567"
              aria-label="Ghana phone number"
              maxLength={24}
              required
              disabled={loading}
            />
          </label>
          <button className="btn-primary phone-otp-submit" type="submit" disabled={loading}>
            {loading ? "Sending code..." : "Send sign-in code"}
          </button>
          <button
            className="phone-otp-create-account"
            type="button"
            onClick={onSignup}
            disabled={loading}
          >
            <strong>Create an account</strong>
          </button>
        </form>
      ) : (
        <form className="phone-otp-form" onSubmit={verifyCode} noValidate>
          <label className="phone-otp-field">
            <span>Verification code</span>
            <input
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              placeholder="6-digit code"
              aria-label="Six-digit verification code"
              maxLength={6}
              required
              disabled={loading}
            />
          </label>
          <button className="btn-primary phone-otp-submit" type="submit" disabled={loading}>
            {loading ? "Verifying..." : "Verify and sign in"}
          </button>
          <button type="button" className="phone-otp-secondary" onClick={resendCode} disabled={loading}>
            Resend code
          </button>
          <button
            type="button"
            className="phone-otp-secondary"
            onClick={() => {
              setCode("");
              setStatus("");
              setError("");
              setStage("phone");
            }}
            disabled={loading}
          >
            Change phone number
          </button>
        </form>
      )}
    </section>
  );
}
