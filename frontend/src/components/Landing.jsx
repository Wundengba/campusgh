import { lazy, Suspense, useEffect, useState } from "react";
import { Ico } from "./Ico.jsx";
import { LegalDocuments } from "./LegalDocuments.jsx";
import { PhoneOtpLogin } from "./PhoneOtpLogin.jsx";
import { getPwaInstallInstructions } from "../utils/pwaInstall.js";
import "./Landing.css";

const StudentSignup = lazy(() =>
  import("./StudentSignup.jsx").then((module) => ({ default: module.StudentSignup })),
);

export function Landing({
  onCreateAccount,
  onStudentIdPasswordLogin,
  onPhonePasswordLogin,
  onEmailPasswordLogin,
  onGoogleAuth,
}) {
  const [signupMode, setSignupMode] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [installingApp, setInstallingApp] = useState(false);
  const [installMessage, setInstallMessage] = useState("");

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

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPromptEvent(event);
    };
    const handleAppInstalled = () => {
      setInstallPromptEvent(null);
      setIsAppInstalled(true);
      setShowInstallHelp(false);
      setInstallMessage("CampusGhana is installed on this device.");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPromptEvent) {
      setShowInstallHelp((current) => !current);
      setInstallMessage("");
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
      setInstallPromptEvent(null);
      setInstallingApp(false);
    }
  };

  return (
    <div className={`landing${signupMode ? " landing-signup" : ""}`}>
      <div className={`landing-box${signupMode ? " signup-box" : ""}`}>
        <div className="landing-title auth-wordmark">CampusGhana</div>
        {signupMode ? (
          <Suspense fallback={<div className="signup-loading" role="status">Loading account form...</div>}>
            <StudentSignup
              onCreateAccount={onCreateAccount}
              onGoogleAuth={onGoogleAuth}
              onBackToLogin={() => setSignupMode(false)}
            />
          </Suspense>
        ) : (
          <PhoneOtpLogin
            onStudentIdPasswordLogin={onStudentIdPasswordLogin}
            onPhonePasswordLogin={onPhonePasswordLogin}
            onEmailPasswordLogin={onEmailPasswordLogin}
            onSignup={() => setSignupMode(true)}
            onGoogleAuth={onGoogleAuth}
          />
        )}
        {!signupMode && (
          <div className="landing-install-wrap">
            {!isAppInstalled && (
              <button
                className="landing-install-btn"
                type="button"
                onClick={handleInstallApp}
                disabled={installingApp}
                aria-expanded={showInstallHelp}
                aria-controls="landing-install-help"
              >
                <span className="landing-install-icon"><Ico name="download" size={18} color="var(--primary-d)" /></span>
                <strong>{installingApp ? "Preparing install..." : "Install CampusGhana"}</strong>
              </button>
            )}
            {installMessage && <p className="landing-install-status" role="status">{installMessage}</p>}
            {!isAppInstalled && showInstallHelp && (
              <div className="landing-install-help" id="landing-install-help">
                {installInstructions}
              </div>
            )}
          </div>
        )}
        {!signupMode && <LegalDocuments />}
      </div>
    </div>
  );
}
