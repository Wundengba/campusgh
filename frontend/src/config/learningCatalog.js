export const LEARNING_RESOURCE_TYPES = [
  { key: "lesson_notes", label: "Lesson notes" },
  { key: "past_questions", label: "Past questions" },
  { key: "course_materials", label: "Course materials" },
  { key: "study_guides", label: "Study guides" },
  { key: "practice", label: "Practice & quizzes" },
];

export const getLearningResourceLabel = (resourceType) =>
  LEARNING_RESOURCE_TYPES.find((item) => item.key === resourceType)?.label ||
  "Learning material";
