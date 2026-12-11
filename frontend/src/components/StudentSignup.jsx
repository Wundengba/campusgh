import { useEffect, useRef, useState } from "react";
import {
  getLatestEligibleDateOfBirth,
  MINIMUM_REGISTRATION_AGE,
} from "../utils/registrationAge.js";
import { getValidInternationalPhone } from "../utils/internationalPhone.js";
import {
  getStudentSignupDateOfBirthError,
  getStudentSignupUsernameError,
} from "../utils/studentSignupValidation.js";
import { TurnstileChallenge } from "./TurnstileChallenge.jsx";
import { LegalDocuments, LEGAL_DOCUMENT_VERSION } from "./LegalDocuments.jsx";
import "./StudentSignup.css";

export function StudentSignup({
  onCreateAccount,
  onBackToLogin,
  onPhoneSignup,
  onVerifyPhoneSignupOtp,
  onSetUsername,
  onLogout,
  initialPhone = "",
  initialEmail = "",
  initialError = "",
  usernameSetupRequired = false,
}) {
  const isProfileSetup = usernameSetupRequired || !!(initialPhone || initialEmail);
  const [stage, setStage] = useState(isProfileSetup ? "profile" : "phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [pendingPhone, setPendingPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneStatus, setPhoneStatus] = useState("");
  const verifiedPhone = initialPhone;
  const [form, setForm] = useState({
    username: "",
    dateOfBirth: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [legalDocumentsAccepted, setLegalDocumentsAccepted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const errorDialogRef = useRef(null);
  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

  useEffect(() => {
    if ((initialPhone || usernameSetupRequired) && stage !== "profile") setStage("profile");
  }, [initialPhone, stage, usernameSetupRequired]);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  useEffect(() => {
    const dialog = errorDialogRef.current;
    if (!error || !dialog || dialog.open) return undefined;
    dialog.showModal();
    const timeoutId = window.setTimeout(() => setError(""), 5000);
    return () => {
      window.clearTimeout(timeoutId);
      if (dialog.open) dialog.close();
    };
  }, [error]);

  const updateField = (event) => {
    const { name, value } = event.target;
    setError("");
    setForm((current) => ({ ...current, [name]: value }));
  };

  const resetTurnstile = () => {
    setTurnstileToken("");
    setTurnstileResetKey((current) => current + 1);
  };

  const requestPhoneSignupCode = async (event) => {
    event.preventDefault();
    const phone = getValidInternationalPhone(phoneInput, "GH");
    if (!phone || !phone.startsWith("+233")) {
      setError("Enter a valid Ghanaian phone number.");
      return;
    }
    if (!legalDocumentsAccepted) {
      setError("Accept the Terms of Use and Privacy Notice before requesting a verification code.");
      return;
    }

    setError("");
    setPhoneStatus("");
    setLoading(true);
    try {
      const result = await onPhoneSignup?.({ phone });
      if (!result?.ok) {
        if (result?.deliveryMayHaveOccurred) {
          setPhoneStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
        } else {
          setError(result?.error || "A verification code could not be sent.");
        }
        return;
      }
      setPendingPhone(phone);
      setPhoneOtp("");
      setPhoneStatus("Verification code sent.");
      setStage("phone-verify");
    } catch {
      setPhoneStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
    } finally {
      setLoading(false);
    }
  };

  const resendPhoneSignupCode = async () => {
    setError("");
    setPhoneStatus("");
    setLoading(true);
    try {
      const result = await onPhoneSignup?.({ phone: pendingPhone });
      if (!result?.ok) {
        if (result?.deliveryMayHaveOccurred) {
          setPhoneStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
        } else {
          setError(result?.error || "A new verification code could not be sent.");
        }
        return;
      }
      setPhoneOtp("");
      setPhoneStatus("A new verification code was sent.");
    } catch {
      setPhoneStatus("SMS delivery could not be confirmed. A code from this attempt may not work; please try again.");
    } finally {
      setLoading(false);
    }
  };

  const verifyPhoneSignupCode = async (event) => {
    event.preventDefault();
    const token = phoneOtp.trim();
    if (!/^\d{6}$/.test(token)) {
      setError("Enter the six-digit verification code.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await onVerifyPhoneSignupOtp?.({
        phone: pendingPhone,
        token,
        termsAccepted: legalDocumentsAccepted,
        privacyNoticeAccepted: legalDocumentsAccepted,
        legalDocumentVersion: LEGAL_DOCUMENT_VERSION,
      });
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

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    const usernameError = getStudentSignupUsernameError(form.username);
    if (usernameError) {
      setError(usernameError);
      return;
    }
    const username = form.username.trim().replace(/^@/, "").toLowerCase();
    if (usernameSetupRequired) {
      setError("");
      setLoading(true);
      try {
        const result = await onSetUsername?.({ username });
        if (!result?.ok) {
          setError(result?.error || "Your username could not be saved.");
        }
      } catch (usernameError) {
        setError(usernameError instanceof Error
          ? usernameError.message
          : "Your username could not be saved. Please try again.");
      } finally {
        setLoading(false);
      }
      return;
    }
    const dateOfBirthError = getStudentSignupDateOfBirthError(form);
    if (dateOfBirthError) {
      setError(dateOfBirthError);
      return;
    }
    if (!verifiedPhone && !legalDocumentsAccepted) {
      setError("Accept the Terms of Use and Privacy Notice to finish setup.");
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setError("Complete the security check before finishing setup.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const result = await onCreateAccount({
        ...form,
        username: form.username.trim().replace(/^@/, "").toLowerCase(),
        phone: verifiedPhone,
        termsAccepted: true,
        privacyNoticeAccepted: true,
        legalDocumentVersion: LEGAL_DOCUMENT_VERSION,
        turnstileToken,
        completeProvisionalAccount: !!verifiedPhone,
      });
      if (!result?.ok) {
        resetTurnstile();
        setError(result?.error || "Your student profile could not be completed.");
        return;
      }
      setAccountCreated(true);
    } catch (profileError) {
      resetTurnstile();
      setError(profileError instanceof Error
        ? profileError.message
        : "Your student profile could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (accountCreated) {
    return (
      <section className="signup-success" aria-live="polite">
        <div className="signup-success-icon" aria-hidden="true">OK</div>
        <h2>Your account is ready</h2>
        <p>{verifiedPhone
          ? "Your phone number is verified, and your account is ready to use."
          : "Your Google account is connected, and your account is ready to use."}</p>
        <button className="btn-primary" type="button" onClick={() => onBackToLogin?.()}>
          Continue
        </button>
      </section>
    );
  }

  return (
    <>
      <form
        className="signup-form"
        onSubmit={(event) => {
          if (stage === "profile") {
            void handleProfileSubmit(event);
          } else if (stage === "phone") {
            void requestPhoneSignupCode(event);
          } else if (stage === "phone-verify") {
            void verifyPhoneSignupCode(event);
          } else {
            event.preventDefault();
          }
        }}
        noValidate
      >
        <div className="signup-intro">
          {stage === "profile" && (
            <h2>{usernameSetupRequired ? "Choose your username" : "Complete your student profile"}</h2>
          )}
          {stage === "profile" && (
            <p>{usernameSetupRequired
              ? "A username is required before you can continue to your student account."
              : "Add your date of birth and choose a username to finish setting up your student account."}</p>
          )}
          {stage === "phone" && (
            <>
              <h2>Sign up with phone</h2>
              <p>We’ll text a verification code to your Ghanaian number.</p>
            </>
          )}
          {stage === "phone-verify" && (
            <>
              <h2>Verify your phone</h2>
              <p>Enter the six-digit code sent to {pendingPhone}.</p>
            </>
          )}
          {phoneStatus && <p className="signup-phone-status" role="status">{phoneStatus}</p>}
        </div>

        {stage === "phone" && (
          <>
            <label className="signup-field">
              <span>Ghana phone number</span>
              <input
                type="tel"
                value={phoneInput}
                onChange={(event) => {
                  setPhoneInput(event.target.value);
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
            <div className="signup-legal-consent">
              <label className="signup-core-confirmation">
                <input
                  type="checkbox"
                  checked={legalDocumentsAccepted}
                  onChange={(event) => setLegalDocumentsAccepted(event.target.checked)}
                  required
                />
                <span>I agree to the Terms of Use and Privacy Notice.</span>
              </label>
              <div className="signup-legal-links">
                <LegalDocuments placement="signup" />
              </div>
            </div>
            <button className="btn-primary signup-submit" type="submit" disabled={loading || !legalDocumentsAccepted}>
              {loading ? "Sending code..." : "Send verification code"}
            </button>
            <button className="signup-back" type="button" onClick={() => onBackToLogin?.()} disabled={loading}>
              Back to sign in
            </button>
          </>
        )}

        {stage === "phone-verify" && (
          <>
            <label className="signup-field">
              <span>Verification code</span>
              <input
                type="text"
                value={phoneOtp}
                onChange={(event) => setPhoneOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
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
            <button className="btn-primary signup-submit" type="submit" disabled={loading}>
              {loading ? "Verifying..." : "Verify phone"}
            </button>
            <button
              className="signup-back"
              type="button"
              onClick={() => void resendPhoneSignupCode()}
              disabled={loading}
            >
              {loading ? "Sending..." : "Resend code"}
            </button>
            <button
              className="signup-back"
              type="button"
              onClick={() => {
                setPhoneInput(pendingPhone);
                setPhoneOtp("");
                setPhoneStatus("");
                setStage("phone");
              }}
              disabled={loading}
            >
              Change phone number
            </button>
          </>
        )}

        {stage === "profile" && (
          <>
            {!usernameSetupRequired && verifiedPhone ? (
              <div className="verified-phone-note">
                <span>Verified phone</span>
                <strong>{verifiedPhone}</strong>
              </div>
            ) : null}
            <label className="signup-field">
              <span>Username</span>
              <div className="signup-username-input">
                <span aria-hidden="true">@</span>
                <input
                  name="username"
                  type="text"
                  value={form.username}
                  onChange={updateField}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck="false"
                  maxLength={25}
                  required
                  aria-label="Username"
                  placeholder="your_username"
                />
              </div>
              <small>Required. Use 3–24 letters, numbers, or underscores.</small>
            </label>
            {!usernameSetupRequired && <label className="signup-field">
              <span>Date of birth</span>
              <input
                className="signup-date-input"
                name="dateOfBirth"
                type="date"
                max={getLatestEligibleDateOfBirth()}
                value={form.dateOfBirth}
                onChange={updateField}
                required
              />
              <small>You must be at least {MINIMUM_REGISTRATION_AGE} years old to create an account.</small>
            </label>}
            {!usernameSetupRequired && !verifiedPhone && <div className="signup-legal-consent">
              <label className="signup-core-confirmation">
                <input
                  type="checkbox"
                  checked={legalDocumentsAccepted}
                  onChange={(event) => setLegalDocumentsAccepted(event.target.checked)}
                  required
                />
                <span>I agree to the Terms of Use and Privacy Notice.</span>
              </label>
              <div className="signup-legal-links">
                <LegalDocuments placement="signup" />
              </div>
            </div>}
            {!usernameSetupRequired && turnstileSiteKey && (
              <TurnstileChallenge
                siteKey={turnstileSiteKey}
                resetKey={turnstileResetKey}
                onToken={setTurnstileToken}
              />
            )}
            <button
              className="btn-primary signup-submit"
              type="submit"
              disabled={loading || (!usernameSetupRequired && !verifiedPhone && !legalDocumentsAccepted)}
            >
              {loading
                ? usernameSetupRequired ? "Saving username..." : "Finishing setup..."
                : usernameSetupRequired ? "Save username" : "Finish student profile"}
            </button>
            {isProfileSetup && (
              <button className="signup-back" type="button" onClick={onLogout} disabled={loading}>
                Sign out
              </button>
            )}
          </>
        )}
      </form>

      <dialog
        ref={errorDialogRef}
        className="signup-error-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="signup-error-title"
        onCancel={(event) => {
          event.preventDefault();
          setError("");
        }}
      >
        <div className="signup-error-brand">CampusGhana</div>
        <h2 id="signup-error-title">
          {stage === "profile"
            ? "Unable to complete setup"
            : "Unable to create account"}
        </h2>
        <p>{error}</p>
        <button className="btn-primary" type="button" onClick={() => setError("")}>
          OK
        </button>
      </dialog>
    </>
  );
}
