const hashSeed = (value) => {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const createRandom = (seed) => {
  let state = hashSeed(seed) || 1;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

const hasSingleChoiceKey = (question) =>
  question.question_type === "multiple_choice"
  && Array.isArray(question.study_answers)
  && question.study_answers.filter((answer) => answer.is_correct).length === 1
  && question.study_answers.length >= 2;

const hasTrueFalseKey = (question) =>
  question.question_type === "true_false"
  && ["true", "false"].includes(String(question.correct_answer || "").toLowerCase());

export function selectDailyPracticeQuestions(questions, date, studentId, limit = 5) {
  const eligible = (questions || []).filter((question) =>
    question.id
    && String(question.question_text || "").trim()
    && (hasSingleChoiceKey(question) || hasTrueFalseKey(question)),
  );
  const random = createRandom(`${studentId}:${date}`);
  const shuffled = [...eligible];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled.slice(0, Math.min(Math.max(1, limit), eligible.length)).map((question) => ({
    id: question.id,
    content_id: question.content_id,
    content_title: question.study_content?.title || question.content_title || "Study material",
    subject: question.study_content?.subject || question.subject || "",
    chapter_index: question.chapter_index ?? null,
    question_text: String(question.question_text).trim(),
    question_type: question.question_type,
    points: Math.max(1, Number(question.points) || 1),
    correct_answer: question.question_type === "multiple_choice"
      ? question.study_answers.find((answer) => answer.is_correct).id
      : String(question.correct_answer).toLowerCase(),
    options: question.question_type === "multiple_choice"
      ? [...question.study_answers]
        .sort((left, right) => left.order_index - right.order_index)
        .map(({ id, answer_text }) => ({ id, answer_text }))
      : [],
  }));
}

export function gradeDailyPractice(questions, answers) {
  const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);
  const earnedPoints = questions.reduce((sum, question) =>
    String(answers[question.id] ?? "").toLowerCase() === String(question.correct_answer).toLowerCase()
      ? sum + question.points
      : sum,
  0);

  return {
    earnedPoints,
    totalPoints,
    percentage: totalPoints ? Math.round((earnedPoints / totalPoints) * 100) : 0,
  };
}
