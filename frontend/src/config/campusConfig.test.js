import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, isValidAcademicYear } from "./campusConfig.js";

test("academic year settings start unconfigured rather than using an expired date", () => {
  assert.equal(DEFAULT_SETTINGS.academicYear, "");
  assert.equal(DEFAULT_SETTINGS.currentTerm, "");
  assert.equal(DEFAULT_SETTINGS.selectionDeadline, "");
});

test("academic years use two consecutive calendar years", () => {
  assert.equal(isValidAcademicYear("2025/2026"), true);
  assert.equal(isValidAcademicYear(" 2025/2026 "), true);
  assert.equal(isValidAcademicYear("2025/2027"), false);
  assert.equal(isValidAcademicYear("2025-2026"), false);
});
