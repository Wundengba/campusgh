export const PWA_UPDATE_READY_EVENT = "campus-pwa-update-ready";
export const PWA_INSTALL_PROMPT_READY_EVENT = "campus-pwa-install-prompt-ready";

export function getDeferredPwaInstallPrompt() {
  return typeof window === "undefined" ? null : window.__campusInstallPrompt || null;
}

export function clearDeferredPwaInstallPrompt() {
  if (typeof window !== "undefined") window.__campusInstallPrompt = null;
}

export function getPwaInstallInstructions(userAgent = "", platform = "", maxTouchPoints = 0) {
  const agent = `${userAgent} ${platform}`;
  if (/electron/i.test(userAgent) || /\bcode\/\d/i.test(userAgent)) {
    return "This in-app browser can't install CampusGhana. Open the site in Chrome or Edge to install it.";
  }
  if (/iphone|ipad|ipod/i.test(agent) || (/macintosh/i.test(agent) && maxTouchPoints > 1)) {
    return "Tap your browser's Share button, then choose Add to Home Screen.";
  }
  if (/android/i.test(agent)) {
    return "Open your browser menu and choose Install app or Add to Home screen.";
  }
  if (/macintosh|mac os x/i.test(agent) && /safari/i.test(userAgent)
    && !/chrome|chromium|edg|firefox/i.test(userAgent)) {
    return "In Safari, choose File, then Add to Dock.";
  }
  if (/chrome|chromium|edg/i.test(userAgent)) {
    return "Select the install icon in the address bar, or open the browser menu and choose Install CampusGhana.";
  }
  return "Open your browser menu and look for Install app or Add to Home Screen. If unavailable, use Chrome or Edge, or Safari on iPhone, iPad, or Mac.";
}
