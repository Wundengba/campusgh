import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStudentCoursePortfolio,
  calculateProfileGoalProgress,
  getStudentProfileCompletenessItems,
  normalizeStudentProfileProjects,
  normalizeStudentProfileSkills,
} from "./studentProfilePortfolio.js";

test("normalizes profile skills without duplicates and enforces the limit", () => {
  assert.deepEqual(normalizeStudentProfileSkills("Design, football, DESIGN"), ["Design", "football"]);
  assert.throws(
    () => normalizeStudentProfileSkills("one, two, three, four, five, six, seven, eight, nine"),
    /up to eight skills/,
  );
  assert.throws(() => normalizeStudentProfileSkills("x".repeat(33)), /32 characters or fewer/);
});

test("validates project titles and allows only safe web URLs", () => {
  assert.deepEqual(normalizeStudentProfileProjects([{
    title: "Science fair",
    description: "A student project",
    url: "https://example.com/project",
  }]), [{
    title: "Science fair",
    description: "A student project",
    url: "https://example.com/project",
  }]);
  assert.throws(
    () => normalizeStudentProfileProjects([{ title: "Unsafe", url: "javascript:alert(1)" }]),
    /http:\/\/ or https:\/\//,
  );
  assert.throws(() => normalizeStudentProfileProjects([{ description: "No title" }]), /needs a title/);
});

test("builds course portfolio counts and a chapter-weighted CGPA from saved progress", () => {
  const portfolio = buildStudentCoursePortfolio({
    enrollments: [
      { id: "enrollment-1", course_id: "course-1" },
      { id: "enrollment-2", course_id: "course-2" },
    ],
    courses: [
      { id: "course-1", title: "Biology", lessons: [{ id: "one" }, { id: "two" }] },
      { id: "course-2", title: "Chemistry", lessons: [{ id: "three" }] },
    ],
    completedProgress: [
      { enrollment_id: "enrollment-1", lesson_id: "one" },
      { enrollment_id: "enrollment-1", lesson_id: "one" },
      { enrollment_id: "enrollment-2", lesson_id: "three" },
    ],
    certificates: [
      { id: "certificate-1", enrollment_id: "enrollment-2", course_title: "Chemistry", issued_at: "2026-01-02" },
    ],
    quizAttempts: [
      { id: "attempt-1", course_id: "course-1", lesson_id: "one", percentage: 85, created_at: "2026-01-01" },
      { id: "attempt-2", course_id: "course-2", lesson_id: "three", percentage: 75, created_at: "2026-01-01" },
    ],
  });

  assert.equal(portfolio.completedCourses, 1);
  assert.equal(portfolio.completedChapters, 2);
  assert.equal(portfolio.totalChapters, 3);
  assert.equal(portfolio.cgpa, "2.33");
  assert.deepEqual(portfolio.quizTrend, [
    { monthKey: "2026-01", label: "Jan 26", score: 80, attemptCount: 2 },
  ]);
  assert.equal(portfolio.courses[1].certificate.id, "certificate-1");
});

test("keeps the most recent eight valid monthly quiz averages for the portfolio trend", () => {
  const portfolio = buildStudentCoursePortfolio({
    quizAttempts: [
      { percentage: 80, created_at: "2025-01-03T00:00:00Z" },
      { percentage: 90, created_at: "2025-01-20T00:00:00Z" },
      { percentage: 140, created_at: "2025-01-22T00:00:00Z" },
      ...Array.from({ length: 9 }, (_, index) => ({
        percentage: 60 + index,
        created_at: `2025-${String(index + 2).padStart(2, "0")}-05T00:00:00Z`,
      })),
    ],
  });

  assert.equal(portfolio.quizTrend.length, 8);
  assert.equal(portfolio.quizTrend[0].monthKey, "2025-03");
  assert.equal(portfolio.quizTrend[7].monthKey, "2025-10");
  assert.equal(portfolio.quizTrend[portfolio.quizTrend.length - 1].score, 68);
});

test("calculates clamped goal progress and leaves unavailable metrics untracked", () => {
  assert.deepEqual(
    calculateProfileGoalProgress(
      { goal_type: "chapters", goal_target: 10 },
      { completedChapters: 12 },
    ),
    { current: 12, target: 10, percentage: 100 },
  );
  assert.equal(
    calculateProfileGoalProgress({ goal_type: "cgpa", goal_target: 3.5 }, { cgpa: null }),
    null,
  );
});

test("profile completeness excludes removed school and location fields", () => {
  const items = getStudentProfileCompletenessItems({
    full_name: "Ama Mensah",
    index: "CG-123",
    class: "",
    contact_email: "ama@example.com",
  });

  assert.equal(items.find((item) => item.key === "username").editable, false);
  assert.equal(items.some((item) => item.key === "education_level"), false);
  assert.equal(items.find((item) => item.key === "contact_email").complete, true);
  assert.equal(items.some((item) => item.key === "institution"), false);
  assert.equal(items.some((item) => item.key === "region"), false);
  assert.equal(items.some((item) => item.key === "district"), false);
  assert.equal(items.some((item) => item.key === "student_id"), false);
});

test("profile completeness uses username instead of an outdated saved name", () => {
  const items = getStudentProfileCompletenessItems({
    username: "ama_mensah",
    full_name: "Ama Mensah",
  });
  assert.equal(items.find((item) => item.key === "username").value, "ama_mensah");
});
