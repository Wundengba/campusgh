const createId = (prefix) =>
  `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

export const normalizeQuizQuestion = (question) => ({
  id: typeof question?.id === "string" ? question.id : createId("question"),
  prompt: typeof question?.prompt === "string" ? question.prompt : "",
  options: Array.isArray(question?.options)
    ? question.options.map((option) => ({
        id: typeof option?.id === "string" ? option.id : createId("option"),
        text: typeof option?.text === "string" ? option.text : "",
      }))
    : [],
  correctOptionId: typeof question?.correctOptionId === "string" ? question.correctOptionId : "",
  explanation: typeof question?.explanation === "string" ? question.explanation : "",
});

const hasFillInBlank = (value) =>
  /_{2,}|\bfill\s+in(?:\s+the)?\s+blank\b|\bcomplete(?:s)?\s+(?:the|this)\s+(?:blank|missing\s+(?:word|term)|sentence|statement)\b|\b(?:which|what)\s+(?:word|term)\s+(?:best\s+)?completes?\s+(?:the|this)\s+(?:sentence|statement)\b/i
    .test(String(value || ""));

export const getQuizQuestionError = (question) => {
  const prompt = typeof question?.prompt === "string" ? question.prompt.trim() : "";
  const options = Array.isArray(question?.options)
    ? question.options.filter((option) => typeof option?.text === "string" && option.text.trim())
    : [];
  if (hasFillInBlank(prompt) || options.some((option) => hasFillInBlank(option.text))) {
    return "Fill-in-the-blank questions are not supported. Use a multiple-choice question.";
  }
  if (!prompt) return "Add a question prompt.";
  if (options.length < 2) return "Add at least two answer choices.";
  if (!options.some((option) => option.id === question.correctOptionId)) {
    return "Mark one answer choice as correct.";
  }
  return "";
};

const QUIZ_STOP_WORDS = new Set(
  "about after again against all also among another any are because been before being between both but can could did does doing down during each few for from further had has have having here hers herself him himself his how into its itself just more most nor not off once only other our ours ourselves out over own same she should some such than that the their theirs them themselves then there these they this those through too under until very was were what when where which while who whom why will with would you your".split(" "),
);

const courseTextTerms = (text) => (text.match(/\b[A-Za-z][A-Za-z'-]{3,}\b/g) || [])
  .filter((term) => !QUIZ_STOP_WORDS.has(term.toLowerCase()));
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const generateCourseQuiz = (course) => {
  const lessons = Array.isArray(course?.lessons) ? course.lessons : [];
  const sentences = lessons.flatMap((lesson, lessonIndex) => {
    const text = String(lesson?.content || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;|&#34;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'");
    return (text.match(/[^.!?\n]+[.!?]?/g) || [])
      .map((sentence) => ({
        lessonIndex,
        lessonTitle: lesson.title || `Lesson ${lessonIndex + 1}`,
        text: sentence.trim().replace(/\s+/g, " "),
      }))
      .filter(({ text: sentence }) => {
        const wordCount = sentence.split(/\s+/).length;
        return wordCount >= 7 && wordCount <= 40 && !hasFillInBlank(sentence);
      });
  });
  const allTerms = [...new Map([
    ...sentences.flatMap(({ text }) => courseTextTerms(text)),
    ...lessons.flatMap((lesson) => courseTextTerms(lesson.title || "")),
    ...courseTextTerms(course?.subject || ""),
  ].map((term) => [term.toLowerCase(), term])).values()];
  const generatedQuestions = [];

  const instructorQuestions = lessons.flatMap((lesson, lessonIndex) =>
    (Array.isArray(lesson.quiz) ? lesson.quiz : [])
      .filter((question) => !getQuizQuestionError(question))
      .map((question, questionIndex) => ({
        ...normalizeQuizQuestion(question),
        id: `instructor-${lessonIndex}-${questionIndex}`,
      })),
  );

  sentences.forEach((sentence, sentenceIndex) => {
    if (generatedQuestions.length >= 10) return;
    const sentenceTerms = new Set(courseTextTerms(sentence.text).map((term) => term.toLowerCase()));
    const answerTerm = courseTextTerms(sentence.text)
      .sort((a, b) => b.length - a.length)
      .find((term) => (sentence.text.match(
        new RegExp(`\\b${escapeRegExp(term)}\\b`, "gi"),
      ) || []).length === 1);
    if (!answerTerm) return;

    const distractors = allTerms.filter((term) =>
      term.toLowerCase() !== answerTerm.toLowerCase()
      && !sentenceTerms.has(term.toLowerCase()))
      .map((term) => sentence.text.replace(
        new RegExp(`\\b${escapeRegExp(answerTerm)}\\b`, "i"),
        term,
      ))
      .filter((statement, index, statements) =>
        statement !== sentence.text && statements.indexOf(statement) === index);
    const options = [sentence.text, ...distractors.slice(0, 3)];
    if (options.length < 2) return;
    const answerIndex = generatedQuestions.length % options.length;
    const positionedOptions = [...options];
    const [answer] = positionedOptions.splice(0, 1);
    positionedOptions.splice(answerIndex, 0, answer);

    generatedQuestions.push({
      id: `generated-${sentence.lessonIndex}-${sentenceIndex}`,
      prompt: `Which statement is accurate according to "${sentence.lessonTitle}"?`,
      explanation: sentence.text,
      options: positionedOptions.map((text, optionIndex) => ({
        id: `generated-${sentence.lessonIndex}-${sentenceIndex}-option-${optionIndex}`,
        text,
      })),
      correctOptionId: `generated-${sentence.lessonIndex}-${sentenceIndex}-option-${answerIndex}`,
    });
  });

  return [...instructorQuestions, ...generatedQuestions].slice(0, 10);
};

const shuffle = (items) => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
};

export const buildMixedCoursePracticeGroups = (
  enrolledCourses,
  completedLessonIdsByEnrollment,
  questionsPerGroup = 5,
) => {
  const groups = [];
  for (const { course, enrollment } of enrolledCourses || []) {
    if (!course?.id || !course.is_published || !enrollment?.id) continue;
    const completedLessonIds = new Set(
      completedLessonIdsByEnrollment?.[enrollment.id] || [],
    );
    const completedLessons = (Array.isArray(course.lessons) ? course.lessons : [])
      .filter((lesson) => lesson?.id && completedLessonIds.has(lesson.id));
    const questionsByLesson = completedLessons.map((lesson) => ({
      lesson,
      questions: generateCourseQuiz({ ...course, lessons: [lesson] }).map((question) => ({
        ...question,
        id: `${course.id}:${lesson.id}:${question.id}`,
        course_id: course.id,
        course_title: course.title,
        lesson_id: lesson.id,
        lesson_title: lesson.title || "Completed chapter",
      })),
    })).filter(({ questions }) => questions.length);
    const questions = questionsByLesson.flatMap(({ questions }) => questions);
    if (!questions.length) continue;

    const firstFromEachLesson = questionsByLesson.map(({ questions: lessonQuestions }) =>
      shuffle(lessonQuestions)[0]);
    const selectedIds = new Set(firstFromEachLesson.map((question) => question.id));
    const remaining = shuffle(questions.filter((question) => !selectedIds.has(question.id)));
    groups.push({
      course_id: course.id,
      course_title: course.title || "Course",
      enrollment_id: enrollment.id,
      questions: [...firstFromEachLesson, ...remaining].slice(
        0,
        Math.max(1, questionsPerGroup),
      ),
    });
  }
  return groups;
};
