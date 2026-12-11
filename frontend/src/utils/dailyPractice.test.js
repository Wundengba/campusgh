import test from "node:test";
import assert from "node:assert/strict";
import {
  gradeDailyPractice,
  selectDailyPracticeQuestions,
} from "./dailyPractice.js";

const QUESTIONS = Array.from({ length: 10 }, (_, index) => ({
  id: `question-${index}`,
  content_id: "material-1",
  question_text: `Question ${index}`,
  question_type: "multiple_choice",
  points: 2,
  study_content: { title: "Algebra", subject: "Mathematics" },
  study_answers: [
    { id: `wrong-${index}`, answer_text: "Wrong", is_correct: false, order_index: 0 },
    { id: `right-${index}`, answer_text: "Right", is_correct: true, order_index: 1 },
  ],
}));

test("selects a stable daily set per student and date from eligible material", () => {
  const first = selectDailyPracticeQuestions(QUESTIONS, "2026-11-24", "student-1", 5);
  assert.deepEqual(
    first.map((question) => question.id),
    selectDailyPracticeQuestions(QUESTIONS, "2026-11-24", "student-1", 5).map((question) => question.id),
  );
  assert.notDeepEqual(
    first.map((question) => question.id),
    selectDailyPracticeQuestions(QUESTIONS, "2026-11-25", "student-1", 5).map((question) => question.id),
  );
  assert.notDeepEqual(
    first.map((question) => question.id),
    selectDailyPracticeQuestions(QUESTIONS, "2026-11-24", "student-2", 5).map((question) => question.id),
  );
  assert.equal(first.length, 5);
  assert.equal(first[0].content_title, "Algebra");
});

test("excludes questions without objective grading keys and supports small banks", () => {
  const invalid = { ...QUESTIONS[0], id: "invalid", study_answers: [] };
  assert.deepEqual(selectDailyPracticeQuestions([invalid], "2026-11-24", "student-1"), []);
  assert.equal(selectDailyPracticeQuestions([QUESTIONS[0]], "2026-11-24", "student-1").length, 1);
});

test("grades stored multiple choice and true-false answers by points", () => {
  const result = gradeDailyPractice([
    { id: "mc", points: 2, correct_answer: "a" },
    { id: "tf", points: 1, correct_answer: "true" },
  ], { mc: "a", tf: "false" });
  assert.deepEqual(result, { earnedPoints: 2, totalPoints: 3, percentage: 67 });
});
