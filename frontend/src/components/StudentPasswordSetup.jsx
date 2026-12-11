import { useState } from "react";
import { PasswordVisibilityInput } from "./PasswordVisibilityInput.jsx";
import {
  getPasswordLengthError,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../utils/passwordPolicy.js";

export function StudentPasswordSetup({ onSavePassword, onLogout }) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const passwordError = getPasswordLengthError(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }
    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const result = await onSavePassword(password);
      if (!result?.ok) {
        setError(result?.error || "Your password could not be changed.");
        return;
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Your password could not be changed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="student-password-setup">
      <form className="student-password-setup-card" onSubmit={handleSubmit}>
        <p className="student-password-setup-eyebrow">ACCOUNT SECURITY</p>
        <h1>Create your password</h1>
        <p>Your school gave you a one-time sign-in password. Choose a private password only you know to continue.</p>
        <label>
          New password
          <PasswordVisibilityInput
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        <label>
          Confirm new password
          <PasswordVisibilityInput
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            required
          />
        </label>
        {error && <p className="student-password-setup-error" role="alert">{error}</p>}
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving password..." : "Save password and continue"}
        </button>
        <button type="button" className="student-password-setup-logout" onClick={onLogout} disabled={saving}>
          Sign out
        </button>
      </form>
    </main>
  );
}
