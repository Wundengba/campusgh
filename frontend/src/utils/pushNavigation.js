const PUSH_NAVIGATION_TARGETS = new Set([
  "announcements",
  "chats",
  "profile",
  "social",
]);

export function getPushNavigationTarget(target) {
  return typeof target === "string" && PUSH_NAVIGATION_TARGETS.has(target)
    ? target
    : null;
}
