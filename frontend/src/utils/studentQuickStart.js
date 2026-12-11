const storageKey = (userId) => userId
  ? `campusghana:student-quick-start:${userId}`
  : null;

export function readQuickStartDismissal(userId) {
  const key = storageKey(userId);
  if (!key) return { dismissed: false, error: "" };

  try {
    return {
      dismissed: globalThis.localStorage.getItem(key) === "true",
      error: "",
    };
  } catch {
    return {
      dismissed: false,
      error: "Quick-start preference could not be read from this browser.",
    };
  }
}

export function saveQuickStartDismissal(userId) {
  const key = storageKey(userId);
  if (!key) return false;

  globalThis.localStorage.setItem(key, "true");
  return true;
}
