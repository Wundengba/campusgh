export function getUserDisplayName(profile, fallback = "") {
  const username = String(profile?.username || "").trim().replace(/^@/, "");
  const candidates = [
    username,
    profile?.display_name,
    profile?.name,
    profile?.full_name,
  ];
  return candidates
    .map((value) => String(value || "").trim())
    .find(Boolean) || fallback;
}

export function withUsernameAsDisplayName(profile) {
  if (!profile || typeof profile !== "object") return profile;
  const username = String(profile.username || "").trim().replace(/^@/, "");
  return username ? { ...profile, display_name: username } : profile;
}
