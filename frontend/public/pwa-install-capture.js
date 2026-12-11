window.__campusInstallPrompt = null;
window.__campusInstallCaptureReady = true;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  window.__campusInstallPrompt = event;
  window.dispatchEvent(new Event("campus-pwa-install-prompt-ready"));
});
