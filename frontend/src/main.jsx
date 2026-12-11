import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";

import { NotificationProvider } from "./components/NotificationSystem.jsx";
import { NetworkStatusBanner } from "./components/NetworkStatusBanner.jsx";
import { AppErrorBoundary } from "./components/AppErrorBoundary.jsx";
import { PwaUpdateBanner } from "./components/PwaUpdateBanner.jsx";
import { PageLoadingSkeleton } from "./components/PageLoadingSkeleton.jsx";
import "./components/PageLoadingSkeleton.css";

const GhanaCampus = lazy(() => import("./App.jsx"));

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) =>
      registration.update()
    ).catch(() => {
      // Ignore registration failures so the app still loads normally.
    });
  });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppErrorBoundary>
      <NotificationProvider>
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <NetworkStatusBanner />
        <PwaUpdateBanner />
        <main id="main-content">
          <Suspense fallback={<PageLoadingSkeleton title="Campus Ghana" />}>
            <GhanaCampus />
          </Suspense>
        </main>
      </NotificationProvider>
    </AppErrorBoundary>
  </StrictMode>
);
