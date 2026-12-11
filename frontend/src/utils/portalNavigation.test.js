import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPortalNavigation,
  isPrimaryNavActive,
} from "./portalNavigation.js";

test("keeps primary navigation compact and exposes secondary pages in the sidebar", () => {
  const items = [
    { section: "Overview" },
    { key: "dashboard", label: "Dashboard" },
    { section: "Learning" },
    { key: "courses", label: "Courses" },
    { key: "assignments", label: "Assignments" },
    { section: "Campus Life" },
    { key: "social", label: "Social" },
    { key: "study-teams", label: "Study Teams", hidden: true },
    { key: "chats", label: "Chats" },
    { section: "Account" },
    { key: "profile", label: "Profile" },
    { key: "more", label: "More" },
  ];

  const navigation = buildPortalNavigation(items, [
    "dashboard",
    "chats",
    "courses",
  ]);

  assert.deepEqual(
    navigation.primary.map(({ key, label }) => ({ key, label })),
    [
      { key: "dashboard", label: "Home" },
      { key: "chats", label: "Chats" },
      { key: "courses", label: "Study" },
    ],
  );
  assert.deepEqual(
    navigation.sidebar.map((item) => item.key || item.section),
    [
      "Overview",
      "dashboard",
      "Learning",
      "courses",
      "assignments",
      "Campus Life",
      "social",
      "chats",
      "Account",
      "profile",
    ],
  );
});

test("marks only the selected destination active", () => {
  assert.equal(isPrimaryNavActive("social", "dashboard"), false);
  assert.equal(isPrimaryNavActive("dashboard", "dashboard"), true);
});
