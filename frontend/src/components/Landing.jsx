import { lazy, Suspense, useEffect, useState } from "react";
import { Ico } from "./Ico.jsx";
import { LegalDocuments } from "./LegalDocuments.jsx";
import { PhoneOtpLogin } from "./PhoneOtpLogin.jsx";
import { ADMIN_LOGIN_PATH } from "../utils/adminLoginRoute.js";
import {
  clearDeferredPwaInstallPrompt,
  getDeferredPwaInstallPrompt,
  getPwaInstallInstructions,
  PWA_INSTALL_PROMPT_READY_EVENT,
  PWA_UPDATE_READY_EVENT,
} from "../utils/pwaInstall.js";
import "./Landing.css";

const StudentSignup = lazy(() =>
  import("./StudentSignup.jsx").then((module) => ({ default: module.StudentSignup })),
);

export function Landing({
  onCreateAccount,
  onSendSignInOtp,
  onVerifySignInOtp,
  onPhoneSignup,
  onVerifyPhoneSignupOtp,
  isAdminLogin = false,
  onAdminSignIn,
}) {
  const [signupMode, setSignupMode] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminLoginError, setAdminLoginError] = useState("");
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(getDeferredPwaInstallPrompt);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [installingApp, setInstallingApp] = useState(false);
  const [installMessage, setInstallMessage] = useState("");
  const [waitingWorker, setWaitingWorker] = useState(null);

  const [isAppInstalled, setIsAppInstalled] = useState(() => typeof window !== "undefined"
    && ((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
      || window.navigator?.standalone === true));
  const installInstructions = getPwaInstallInstructions(
    typeof navigator === "undefined" ? "" : navigator.userAgent,
    typeof navigator === "undefined" ? "" : navigator.platform,
    typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleInstallPromptReady = () => {
      setInstallPromptEvent(getDeferredPwaInstallPrompt());
    };
    const handleAppInstalled = () => {
      clearDeferredPwaInstallPrompt();
      setInstallPromptEvent(null);
      setIsAppInstalled(true);
      setShowInstallHelp(false);
      setInstallMessage("CampusGhana is installed on this device.");
    };
    const handleUpdateReady = (event) => {
      if (event.detail?.worker) setWaitingWorker(event.detail.worker);
    };

    window.addEventListener(PWA_INSTALL_PROMPT_READY_EVENT, handleInstallPromptReady);
    handleInstallPromptReady();
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener(PWA_UPDATE_READY_EVENT, handleUpdateReady);
    let cancelled = false;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready.then((registration) => {
        if (!cancelled && registration.waiting && navigator.serviceWorker.controller) {
          handleUpdateReady({ detail: { worker: registration.waiting } });
        }
      }).catch((updateError) => {
        console.error("Could not check for a CampusGhana update:", updateError);
      });
    }
    return () => {
      cancelled = true;
      window.removeEventListener(PWA_INSTALL_PROMPT_READY_EVENT, handleInstallPromptReady);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener(PWA_UPDATE_READY_EVENT, handleUpdateReady);
    };
  }, []);

  const handleInstallApp = async () => {
    if (isAppInstalled && waitingWorker) {
      setInstallingApp(true);
      setInstallMessage("");
      try {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => window.location.reload(),
          { once: true },
        );
        waitingWorker.postMessage({ type: "SKIP_WAITING" });
        setInstallMessage("Installing the latest CampusGhana update...");
      } catch (updateError) {
        console.error("Could not apply the CampusGhana update:", updateError);
        setInstallMessage("The update could not be applied. Please try again.");
      } finally {
        setInstallingApp(false);
      }
      return;
    }

    if (!installPromptEvent) {
      setShowInstallHelp(true);
      setInstallMessage("This browser cannot open the install prompt. Use these steps instead:");
      return;
    }

    setInstallingApp(true);
    try {
      await installPromptEvent.prompt();
      const choice = await installPromptEvent.userChoice;
      if (choice?.outcome === "accepted") {
        setIsAppInstalled(true);
        setShowInstallHelp(false);
        setInstallMessage("CampusGhana is being installed.");
      } else {
        setShowInstallHelp(true);
        setInstallMessage("You can also install CampusGhana from your browser menu:");
      }
    } catch (installError) {
      console.error("Could not open the CampusGhana install prompt:", installError);
      setShowInstallHelp(true);
      setInstallMessage("The install prompt is unavailable. Follow these steps instead:");
    } finally {
      clearDeferredPwaInstallPrompt();
      setInstallPromptEvent(null);
      setInstallingApp(false);
    }
  };

  const handleAdminSignIn = async (event) => {
    event.preventDefault();
    setAdminLoginError("");
    setAdminLoginLoading(true);
    try {
      const result = await onAdminSignIn?.({
        email: adminEmail.trim(),
        password: adminPassword,
      });
      if (!result?.ok) {
        setAdminLoginError(result?.error || "Admin sign-in failed. Please try again.");
      }
    } catch (error) {
      setAdminLoginError(error?.message || "Admin sign-in failed. Please try again.");
    } finally {
      setAdminLoginLoading(false);
    }
  };

  return (
    <div className={`landing${signupMode ? " landing-signup" : ""}`}>
      <div className={`landing-box${signupMode ? " signup-box" : ""}`}>
        <div className="landing-title auth-wordmark">CampusGhana</div>
        {!isAdminLogin && !signupMode && (!isAppInstalled || waitingWorker) && (
          <div className="landing-install-wrap">
            <button
              className="landing-install-btn"
              type="button"
              onClick={handleInstallApp}
              disabled={installingApp}
              aria-expanded={showInstallHelp}
              aria-controls="landing-install-help"
            >
              <span className="landing-install-icon">
                <Ico name="download" size={18} color="var(--primary-d)" />
              </span>
              <strong>
                {installingApp
                  ? (isAppInstalled && waitingWorker ? "Updating..." : "Opening install...")
                  : (isAppInstalled && waitingWorker ? "Update CampusGhana" : "Install CampusGhana")}
              </strong>
            </button>
            {installMessage && <p className="landing-install-status" role="status">{installMessage}</p>}
            {!isAppInstalled && showInstallHelp && (
              <div className="landing-install-help" id="landing-install-help">
                {installInstructions}
              </div>
            )}
          </div>
        )}
        {isAdminLogin ? (
          <section className="landing-admin-login" aria-labelledby="admin-login-title">
            <h2 id="admin-login-title">Administrator sign in</h2>
            <p>Use the email and password assigned to your admin account.</p>
            {adminLoginError && (
              <p className="alert alert-danger" role="alert">{adminLoginError}</p>
            )}
            <form className="landing-admin-login-form" onSubmit={handleAdminSignIn}>
              <label>
                <span>Email address</span>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(event) => setAdminEmail(event.target.value)}
                  autoComplete="username"
                  required
                  disabled={adminLoginLoading}
                />
              </label>
              <label>
                <span>Password</span>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(event) => setAdminPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                  disabled={adminLoginLoading}
                />
              </label>
              <button
                className="btn-primary"
                type="submit"
                disabled={adminLoginLoading}
              >
                {adminLoginLoading ? "Signing in..." : "Sign in"}
              </button>
            </form>
            <a className="landing-admin-login-link" href="/">
              Back to CampusGhana sign in
            </a>
          </section>
        ) : signupMode ? (
          <Suspense fallback={<div className="signup-loading" role="status">Loading account form...</div>}>
            <StudentSignup
              onCreateAccount={onCreateAccount}
              onPhoneSignup={onPhoneSignup}
              onVerifyPhoneSignupOtp={onVerifyPhoneSignupOtp}
              onBackToLogin={() => setSignupMode(false)}
            />
          </Suspense>
        ) : (
          <PhoneOtpLogin
            onSendSignInOtp={onSendSignInOtp}
            onVerifySignInOtp={onVerifySignInOtp}
            onSignup={() => setSignupMode(true)}
          />
        )}
        {!signupMode && !isAdminLogin && (
          <>
            <a className="landing-admin-login-link" href={ADMIN_LOGIN_PATH}>
              Admin login
            </a>
            <LegalDocuments />
          </>
        )}
      </div>
    </div>
  );
}
