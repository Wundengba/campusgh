import { useEffect, useRef, useState } from "react";
import { GHANA_DISTRICTS } from "../data/ghanaDistricts.js";
import {
  getLatestEligibleDateOfBirth,
  MINIMUM_REGISTRATION_AGE,
} from "../utils/registrationAge.js";
import { resizeStudentPhotoDataUrl } from "../utils/studentPhoto.js";
import { getStudentSignupDetailsError } from "../utils/studentSignupValidation.js";
import { TurnstileChallenge } from "./TurnstileChallenge.jsx";
import { LegalDocuments, LEGAL_DOCUMENT_VERSION } from "./LegalDocuments.jsx";
import "./StudentSignup.css";

export function StudentSignup({
  onCreateAccount,
  onBackToLogin,
  onGoogleAuth,
  onLogout,
  initialPhone = "",
  initialEmail = "",
}) {
  const isProfileSetup = !!(initialPhone || initialEmail);
  const [stage, setStage] = useState(isProfileSetup ? "profile" : "account");
  const verifiedPhone = initialPhone;
  const [form, setForm] = useState({
    fullName: "",
    gender: "",
    dateOfBirth: "",
    region: "",
  });
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [createdStudentId, setCreatedStudentId] = useState("");
  const [coreDetailsConfirmed, setCoreDetailsConfirmed] = useState(false);
  const [legalDocumentsAccepted, setLegalDocumentsAccepted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const errorDialogRef = useRef(null);
  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

  useEffect(() => {
    if (!photo) {
      setPhotoPreview("");
      return undefined;
    }
    const previewUrl = URL.createObjectURL(photo);
    setPhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photo]);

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
    if (["fullName", "gender", "dateOfBirth"].includes(name)) {
      setCoreDetailsConfirmed(false);
    }
    setForm((current) => ({ ...current, [name]: value }));
  };

  const resetTurnstile = () => {
    setTurnstileToken("");
    setTurnstileResetKey((current) => current + 1);
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    const detailsError = getStudentSignupDetailsError(form, GHANA_DISTRICTS);
    if (detailsError) {
      setError(detailsError);
      return;
    }
    if (!coreDetailsConfirmed) {
      setError("Confirm that your core details are correct.");
      return;
    }
    if (!legalDocumentsAccepted) {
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
      const photoDataUrl = photo
        ? await resizeStudentPhotoDataUrl(photo)
        : null;
      const result = await onCreateAccount({
        ...form,
        phone: verifiedPhone,
        termsAccepted: true,
        privacyNoticeAccepted: true,
        legalDocumentVersion: LEGAL_DOCUMENT_VERSION,
        turnstileToken,
        fullName: form.fullName.trim(),
        photoDataUrl,
      });
      if (!result?.ok) {
        resetTurnstile();
        setError(result?.error || "Your student profile could not be completed.");
        return;
      }
      setCreatedStudentId(result.studentId);
    } catch (profileError) {
      resetTurnstile();
      setError(profileError instanceof Error
        ? profileError.message
        : "Your student profile could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (createdStudentId) {
    return (
      <section className="signup-success" aria-live="polite">
        <div className="signup-success-icon" aria-hidden="true">OK</div>
        <h2>Your account is ready</h2>
        <p>{verifiedPhone
          ? "Your phone number is verified. Save your Student ID for school services:"
          : "Your Google account is connected. Save your Student ID for school services:"}</p>
        {verifiedPhone && (
          <div className="signup-student-id">
            <span>Phone number</span>
            <strong>{verifiedPhone}</strong>
          </div>
        )}
        <div className="signup-student-id">
          <span>Student ID</span>
          <strong>{createdStudentId}</strong>
        </div>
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
          } else {
            event.preventDefault();
          }
        }}
        noValidate
      >
        <div className="signup-intro">
          <h2>
            {stage === "profile"
              ? "Complete your student profile"
              : "Create your account"}
          </h2>
          {stage === "profile" && (
            <p>Add your details to finish setting up your student account.</p>
          )}
          {stage === "account" && (
            <p className="signup-account-note">Continue with Google, then complete your student profile.</p>
          )}
        </div>

        {stage === "account" && (
          <>
            <button
              className="signup-google-button"
              type="button"
              disabled={loading || !onGoogleAuth}
              onClick={async () => {
                setError("");
                setLoading(true);
                try {
                  const result = await onGoogleAuth?.();
                  if (!result?.ok) {
                    setError(result?.error || "Google sign-up could not be started.");
                  }
                } catch (googleError) {
                  setError(googleError instanceof Error
                    ? googleError.message
                    : "Google sign-up could not be started.");
                } finally {
                  setLoading(false);
                }
              }}
            >
              <svg className="gmail-auth-icon" viewBox="0 0 18 18" aria-hidden="true">
                <path fill="#4285F4" d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.143 4.143 0 0 1-1.796 2.717v2.258h2.909c1.702-1.567 2.683-3.874 2.683-6.615z" />
                <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.909-2.258c-.806.54-1.835.861-3.047.861-2.345 0-4.329-1.583-5.04-3.714H.957v2.332A9 9 0 0 0 9 18z" />
                <path fill="#FBBC05" d="M3.96 10.709A5.42 5.42 0 0 1 3.682 9c0-.592.102-1.169.278-1.709V4.959H.957A9 9 0 0 0 0 9c0 1.452.347 2.827.957 4.041l3.003-2.332z" />
                <path fill="#EA4335" d="M9 3.58c1.322 0 2.508.454 3.44 1.344l2.581-2.581C13.463.892 11.426 0 9 0A9 9 0 0 0 .957 4.959L3.96 7.291C4.671 5.16 6.655 3.58 9 3.58z" />
              </svg>
              Sign up with Gmail
            </button>
            <button className="signup-back" type="button" onClick={() => onBackToLogin?.()} disabled={loading}>
              Back to sign in
            </button>
          </>
        )}

        {stage === "profile" && (
          <>
            {verifiedPhone ? (
              <div className="verified-phone-note">
                <span>Verified phone</span>
                <strong>{verifiedPhone}</strong>
              </div>
            ) : initialEmail ? (
              <div className="verified-phone-note">
                <span>Google account</span>
                <strong>{initialEmail}</strong>
              </div>
            ) : null}
            <div className="signup-grid">
              <label className="signup-field">
                <span>Full name</span>
                <input name="fullName" value={form.fullName} onChange={updateField} autoComplete="name" maxLength={120} required />
              </label>
              <label className="signup-field">
                <span>Gender</span>
                <select name="gender" value={form.gender} onChange={updateField} required>
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </label>
              <label className="signup-field">
                <span>Date of birth</span>
                <input name="dateOfBirth" type="date" max={getLatestEligibleDateOfBirth()} value={form.dateOfBirth} onChange={updateField} required />
                <small>You must be at least {MINIMUM_REGISTRATION_AGE} years old to create an account.</small>
              </label>
              <label className="signup-field">
                <span>Region</span>
                <select name="region" value={form.region} onChange={updateField} required>
                  <option value="">Select region</option>
                  {GHANA_DISTRICTS.map((region) => (
                    <option key={region.name} value={region.name}>{region.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <details className="signup-photo-details">
              <summary>Add a profile photo <span>Optional</span></summary>
              <div className="signup-photo-row">
                {photoPreview
                  ? <img className="signup-photo-preview" src={photoPreview} alt="Selected display photo preview" />
                  : <div className="signup-photo-placeholder" aria-hidden="true">Photo</div>}
                <label className="signup-field signup-photo-field">
                  <span>Choose an image</span>
                  <input type="file" accept="image/*" onChange={(event) => {
                    const nextPhoto = event.target.files?.[0] || null;
                    if (nextPhoto && nextPhoto.size > 10 * 1024 * 1024) {
                      setPhoto(null);
                      setError("Choose a photo smaller than 10 MB.");
                      event.target.value = "";
                      return;
                    }
                    setPhoto(nextPhoto);
                    setError("");
                  }} />
                  <small>You can change this later.</small>
                </label>
              </div>
            </details>

            <label className="signup-core-confirmation">
              <input
                type="checkbox"
                checked={coreDetailsConfirmed}
                onChange={(event) => setCoreDetailsConfirmed(event.target.checked)}
                required
              />
              <span>I confirm my name, gender, and date of birth are correct.</span>
            </label>
            <p className="signup-details-note">Changes to these details after signup must be requested from an administrator.</p>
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
            {turnstileSiteKey && (
              <TurnstileChallenge
                siteKey={turnstileSiteKey}
                resetKey={turnstileResetKey}
                onToken={setTurnstileToken}
              />
            )}
            <button className="btn-primary signup-submit" type="submit" disabled={loading || !coreDetailsConfirmed || !legalDocumentsAccepted}>
              {loading ? "Finishing setup..." : "Finish student profile"}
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
