import assert from "node:assert/strict";
import test from "node:test";
import { buildMixedCoursePracticeGroups } from "./courseQuiz.js";

const makeQuestion = (index) => ({
  id: `question-${index}`,
  prompt: `Question ${index}?`,
  options: [
    { id: `correct-${index}`, text: "Correct answer" },
    { id: `wrong-${index}`, text: "Wrong answer" },
  ],
  correctOptionId: `correct-${index}`,
});

const makeEnrolledCourse = (index) => {
  const enrollment = { id: `enrollment-${index}` };
  return {
    enrollment,
    course: {
      id: `course-${index}`,
      title: `Course ${index}`,
      is_published: true,
      lessons: [
        {
          id: "completed-lesson",
          title: "Completed lesson",
          quiz: Array.from({ length: 7 }, (_, questionIndex) => makeQuestion(questionIndex)),
        },
        {
          id: "uncompleted-lesson",
          title: "Uncompleted lesson",
          quiz: [makeQuestion("uncompleted")],
        },
      ],
    },
  };
};

test("builds mixed groups across all enrolled courses using only completed chapters", () => {
  const enrolledCourses = Array.from({ length: 6 }, (_, index) => makeEnrolledCourse(index));
  const completedLessonIdsByEnrollment = Object.fromEntries(
    enrolledCourses.map(({ enrollment }) => [enrollment.id, ["completed-lesson"]]),
  );

  const groups = buildMixedCoursePracticeGroups(enrolledCourses, completedLessonIdsByEnrollment);

  assert.equal(groups.length, 6);
  groups.forEach((group) => {
    assert.equal(group.questions.length, 5);
    assert.ok(group.questions.every((question) => question.lesson_id === "completed-lesson"));
  });
});

test("does not offer groups without completed lessons and quiz questions", () => {
  const enrolledCourse = makeEnrolledCourse(1);
  const groups = buildMixedCoursePracticeGroups([enrolledCourse], {
    [enrolledCourse.enrollment.id]: [],
  });

  assert.deepEqual(groups, []);
});
