import test from "node:test";
import assert from "node:assert/strict";
import {
  getCampaignImageError,
  getAdCampaignStatus,
  getCampaignPlacements,
  getStudentAdsForPlacement,
  getStudentDashboardAds,
  isEligibleStudentAdStatus,
  isValidHttpsUrl,
} from "./adCampaigns.js";

const now = new Date("2026-11-22T12:00:00.000Z");

test("only shows active dashboard ads within their schedule", () => {
  const campaigns = [
    { id: "active", status: "active", placement: "student_dashboard", starts_at: "2026-11-22T11:00:00Z", ends_at: null, reach_target: 100, reached_count: 2 },
    { id: "scheduled", status: "active", placement: "student_dashboard", starts_at: "2026-11-22T13:00:00Z", ends_at: null, reach_target: 100, reached_count: 0 },
    { id: "ended", status: "active", placement: "student_dashboard", starts_at: "2026-11-22T10:00:00Z", ends_at: "2026-11-22T11:00:00Z", reach_target: 100, reached_count: 0 },
    { id: "paused", status: "paused", placement: "student_dashboard", starts_at: "2026-11-22T10:00:00Z", ends_at: null, reach_target: 100, reached_count: 0 },
    { id: "other-placement", status: "active", placement: "social_feed", starts_at: "2026-11-22T10:00:00Z", ends_at: null, reach_target: 100, reached_count: 0 },
    { id: "target-reached", status: "active", placement: "student_dashboard", starts_at: "2026-11-22T10:00:00Z", ends_at: null, reach_target: 10, reached_count: 10 },
  ];

  assert.deepEqual(
    getStudentDashboardAds(campaigns, now).map((campaign) => campaign.id),
    ["active"],
  );
});

test("limits the dashboard to the two most recently created campaigns", () => {
  const campaigns = ["2026-11-22T10:00:00Z", "2026-11-22T11:00:00Z", "2026-11-22T09:00:00Z"]
    .map((createdAt, index) => ({
      id: String(index),
      status: "active",
      placement: "student_dashboard",
      starts_at: "2026-11-22T10:00:00Z",
      ends_at: null,
      created_at: createdAt,
      reach_target: 100,
      reached_count: 0,
    }));

  assert.deepEqual(
    getStudentDashboardAds(campaigns, now).map((campaign) => campaign.id),
    ["1", "0"],
  );
});

test("only excludes campaigns once their global reach target is met", () => {
  const campaigns = [
    { id: "new", status: "active", placement: "social_feed", starts_at: "2026-11-22T10:00:00Z", reach_target: 10, reached_count: 2, created_at: "2026-11-22T11:00:00Z" },
    { id: "under-target", status: "active", placement: "social_feed", starts_at: "2026-11-22T10:00:00Z", reach_target: 10, reached_count: 3, created_at: "2026-11-22T10:00:00Z" },
    { id: "full", status: "active", placement: "social_feed", starts_at: "2026-11-22T10:00:00Z", reach_target: 3, reached_count: 3, created_at: "2026-11-22T12:00:00Z" },
    { id: "other-placement", status: "active", placement: "social_events", starts_at: "2026-11-22T10:00:00Z", reach_target: 10, reached_count: 0, created_at: "2026-11-22T13:00:00Z" },
  ];

  assert.deepEqual(
    getStudentAdsForPlacement(campaigns, "social_feed", now, 2).map(({ id }) => id),
    ["new", "under-target"],
  );
});

test("delivers a campaign to every selected placement and supports legacy campaigns", () => {
  const campaign = {
    id: "multi-placement",
    status: "active",
    placement: "student_dashboard",
    placements: ["social_feed", "social_events"],
    starts_at: "2026-11-22T10:00:00Z",
  };

  assert.deepEqual(getCampaignPlacements(campaign), ["social_feed", "social_events"]);
  assert.deepEqual(
    getStudentAdsForPlacement([campaign], "social_feed", now),
    [campaign],
  );
  assert.deepEqual(
    getStudentAdsForPlacement([campaign], "social_events", now),
    [campaign],
  );
  assert.deepEqual(
    getStudentAdsForPlacement([campaign], "student_dashboard", now),
    [],
  );
  assert.deepEqual(
    getCampaignPlacements({ placement: "student_dashboard" }),
    ["student_dashboard"],
  );
});

test("keeps server-approved ads renderable without exposing reach metrics", () => {
  const campaign = {
    id: "private-metrics",
    status: "active",
    placement: "social_events",
    starts_at: "2026-11-22T10:00:00Z",
  };

  assert.deepEqual(
    getStudentAdsForPlacement([campaign], "social_events", now),
    [campaign],
  );
});

test("derives the admin-facing campaign schedule state", () => {
  assert.equal(getAdCampaignStatus({ status: "draft" }, now), "Draft");
  assert.equal(getAdCampaignStatus({ status: "paused" }, now), "Paused");
  assert.equal(getAdCampaignStatus({ status: "paused", reach_target: 10, reached_count: 10 }, now), "Target reached");
  assert.equal(
    getAdCampaignStatus({
      status: "active",
      starts_at: "2026-11-22T13:00:00Z",
      ends_at: null,
    }, now),
    "Scheduled",
  );
  assert.equal(
    getAdCampaignStatus({
      status: "active",
      starts_at: "2026-11-22T10:00:00Z",
      ends_at: "2026-11-22T11:00:00Z",
    }, now),
    "Ended",
  );
  assert.equal(
    getAdCampaignStatus({
      status: "active",
      starts_at: "2026-11-22T10:00:00Z",
      ends_at: null,
    }, now),
    "Live",
  );
});

test("accepts HTTPS ad links and rejects other protocols", () => {
  assert.equal(isValidHttpsUrl("https://campusghana.edu.gh"), true);
  assert.equal(isValidHttpsUrl("javascript:alert(1)"), false);
  assert.equal(isValidHttpsUrl("http://campusghana.edu.gh"), false);
  assert.equal(isValidHttpsUrl(""), false);
});

test("validates uploaded campaign image types and size", () => {
  assert.equal(getCampaignImageError({ type: "image/png", size: 1024 }), "");
  assert.match(
    getCampaignImageError({ type: "image/svg+xml", size: 1024 }),
    /JPG, PNG, WebP, or GIF/,
  );
  assert.match(
    getCampaignImageError({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 }),
    /5 MB or smaller/,
  );
});

test("allows active and confirmed students to receive ads only", () => {
  assert.equal(isEligibleStudentAdStatus("active"), true);
  assert.equal(isEligibleStudentAdStatus("confirmed"), true);
  assert.equal(isEligibleStudentAdStatus("suspended"), false);
  assert.equal(isEligibleStudentAdStatus("pending"), false);
  assert.equal(isEligibleStudentAdStatus(null), false);
});
