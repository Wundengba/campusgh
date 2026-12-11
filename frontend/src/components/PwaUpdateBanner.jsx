import { useEffect, useState } from "react";
import { PWA_UPDATE_READY_EVENT } from "../utils/pwaInstall.js";

export function PwaUpdateBanner() {
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [landingVisible, setLandingVisible] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return undefined;
    let cancelled = false;
    let registration;
    let installingWorker;

    const publishWaitingWorker = () => {
      const worker = registration?.waiting;
      if (!worker || !navigator.serviceWorker.controller) return;
      setWaitingWorker(worker);
      window.dispatchEvent(new CustomEvent(PWA_UPDATE_READY_EVENT, { detail: { worker } }));
    };
    const handleWorkerStateChange = () => {
      if (installingWorker?.state === "installed") publishWaitingWorker();
    };
    const handleUpdateFound = () => {
      installingWorker = registration?.installing;
      installingWorker?.addEventListener("statechange", handleWorkerStateChange);
    };

    navigator.serviceWorker.ready.then((readyRegistration) => {
      if (cancelled) return;
      registration = readyRegistration;
      registration.addEventListener("updatefound", handleUpdateFound);
      if (registration.waiting) {
        publishWaitingWorker();
      } else if (registration.installing) {
        handleUpdateFound();
      }
    }).catch((error) => {
      console.error("Could not monitor CampusGhana service-worker updates:", error);
    });

    return () => {
      cancelled = true;
      registration?.removeEventListener("updatefound", handleUpdateFound);
      installingWorker?.removeEventListener("statechange", handleWorkerStateChange);
    };
  }, []);

  useEffect(() => {
    const updateLandingVisibility = () => {
      setLandingVisible(Boolean(document.querySelector(".landing")));
    };
    updateLandingVisibility();
    const observer = new MutationObserver(updateLandingVisibility);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  if (!waitingWorker) return null;
  if (landingVisible) return null;

  const applyUpdate = () => {
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  return (
    <aside role="status" aria-live="polite" style={{ position: "fixed", zIndex: 10000, left: 16, right: 16, bottom: 16, maxWidth: 420, margin: "0 auto", padding: 14, borderRadius: 12, background: "#0f172a", color: "#fff", boxShadow: "0 12px 32px rgba(15,23,42,.28)", display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
      <span>A new CampusGhana version is ready.</span>
      <button type="button" onClick={applyUpdate} style={{ border: 0, borderRadius: 8, padding: "8px 12px", background: "#2563eb", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
        Update
      </button>
    </aside>
  );
}
