const CAMPAIGN_IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_CAMPAIGN_IMAGE_BYTES = 5 * 1024 * 1024;

export function isValidHttpsUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function getCampaignImageError(file) {
  if (!file) return "";
  if (!CAMPAIGN_IMAGE_CONTENT_TYPES.has(file.type)) {
    return "Choose a JPG, PNG, WebP, or GIF image.";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "Choose a non-empty image file.";
  }
  if (file.size > MAX_CAMPAIGN_IMAGE_BYTES) {
    return "Campaign images must be 5 MB or smaller.";
  }
  return "";
}

export function isEligibleStudentAdStatus(status) {
  const normalizedStatus = String(status || "").trim().toLowerCase();
  return normalizedStatus === "active" || normalizedStatus === "confirmed";
}

export function getCampaignPlacements(campaign) {
  const placements = Array.isArray(campaign?.placements) && campaign.placements.length
    ? campaign.placements
    : campaign?.placement
      ? [campaign.placement]
      : [];
  return [...new Set(placements.filter((placement) =>
    typeof placement === "string" && placement.trim(),
  ))];
}

export function getStudentAdsForPlacement(
  campaigns,
  placement,
  now = new Date(),
  limit = 1,
) {
  const nowTime = now.getTime();
  return (Array.isArray(campaigns) ? campaigns : [])
    .filter((campaign) => {
      if (
        campaign?.status !== "active" ||
        !getCampaignPlacements(campaign).includes(placement)
      ) {
        return false;
      }

      const target = Number(campaign.reach_target);
      const currentReach = Number(campaign.reached_count || 0);
      const startsAt = Date.parse(campaign.starts_at || "");
      const endsAt = campaign.ends_at ? Date.parse(campaign.ends_at) : null;
      const hasReachMetrics = campaign.reach_target != null;
      return (!hasReachMetrics || (
        Number.isInteger(target)
        && target > 0
        && Number.isInteger(currentReach)
        && currentReach < target
      ))
        && Number.isFinite(startsAt)
        && startsAt <= nowTime
        && (endsAt === null || (Number.isFinite(endsAt) && endsAt > nowTime));
    })
    .sort((left, right) =>
      Date.parse(right.created_at || 0) - Date.parse(left.created_at || 0),
    )
    .slice(0, Math.max(0, limit));
}

export function getAdCampaignStatus(campaign, now = new Date()) {
  if (campaign?.status === "draft") return "Draft";
  if (
    Number(campaign?.reach_target) > 0 &&
    Number(campaign?.reached_count || 0) >= Number(campaign.reach_target)
  ) {
    return "Target reached";
  }
  if (campaign?.status === "paused") return "Paused";

  const startsAt = Date.parse(campaign?.starts_at || "");
  if (!Number.isFinite(startsAt) || startsAt > now.getTime()) return "Scheduled";

  const endsAt = campaign?.ends_at ? Date.parse(campaign.ends_at) : null;
  if (endsAt !== null && (!Number.isFinite(endsAt) || endsAt <= now.getTime())) {
    return "Ended";
  }
  return "Live";
}

export function getStudentDashboardAds(campaigns, now = new Date()) {
  return getStudentAdsForPlacement(
    campaigns,
    "student_dashboard",
    now,
    2,
  );
}
