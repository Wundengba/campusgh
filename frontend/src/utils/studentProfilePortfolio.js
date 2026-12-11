import { calculateRegisteredCourseCgpa } from "./courseCgpa.js";
import { getUserDisplayName } from "./userDisplayName.js";

export const DEFAULT_STUDENT_PROFILE_PORTFOLIO = Object.freeze({
  goal_title: "",
  goal_type: "chapters",
  goal_target: null,
  goal_due_date: "",
  skills: [],
  projects: [],
  share_goal: false,
  share_skills: false,
  share_projects: false,
  share_achievements: false,
  share_institution: false,
  share_public: false,
});

export const normalizeStudentProfileSkills = (value) => {
  const entries = Array.isArray(value) ? value : String(value || "").split(",");
  const skills = [];
  const seen = new Set();
  entries.forEach((entry) => {
    const skill = String(entry || "").trim();
    if (!skill) return;
    if (skill.length > 32) throw new Error("Keep each skill to 32 characters or fewer.");
    const key = skill.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      skills.push(skill);
    }
  });
  if (skills.length > 8) throw new Error("Add up to eight skills.");
  return skills;
};

const normalizeProjectUrl = (value) => {
  const url = String(value || "").trim();
  if (!url) return "";
  if (url.length > 2048) throw new Error("Project links must be 2,048 characters or fewer.");
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("Enter a valid project link beginning with http:// or https://.");
  }
  if (!["http:", "https:"].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) {
    throw new Error("Project links must use http:// or https:// and cannot contain credentials.");
  }
  return parsedUrl.toString();
};

export const normalizeStudentProfileProjects = (value) => {
  if (!Array.isArray(value)) throw new Error("Projects must be a list.");
  if (value.length > 5) throw new Error("Add up to five projects.");
  return value.map((project) => {
    const title = String(project?.title || "").trim();
    const description = String(project?.description || "").trim();
    if (!title) throw new Error("Each project needs a title.");
    if (title.length > 80) throw new Error("Project titles must be 80 characters or fewer.");
    if (description.length > 280) throw new Error("Project descriptions must be 280 characters or fewer.");
    return {
      title,
      description,
      url: normalizeProjectUrl(project?.url),
    };
  });
};

export const buildStudentCoursePortfolio = ({
  enrollments = [],
  courses = [],
  completedProgress = [],
  certificates = [],
  quizAttempts = [],
} = {}) => {
  const coursesById = new Map(courses.map((course) => [String(course.id), course]));
  const lessonsByEnrollment = new Map();
  completedProgress.forEach((row) => {
    if (!row?.enrollment_id || !row?.lesson_id) return;
    const completed = lessonsByEnrollment.get(row.enrollment_id) || new Set();
    completed.add(String(row.lesson_id));
    lessonsByEnrollment.set(row.enrollment_id, completed);
  });
  const certificatesByEnrollment = new Map(
    certificates
      .filter((certificate) => certificate?.enrollment_id)
      .map((certificate) => [certificate.enrollment_id, certificate]),
  );
  const registeredCourses = enrollments.map((enrollment) => {
    const course = coursesById.get(String(enrollment.course_id));
    const validLessons = (Array.isArray(course?.lessons) ? course.lessons : [])
      .filter((lesson) => String(lesson?.id || "").trim());
    const completedLessonIds = [...(lessonsByEnrollment.get(enrollment.id) || [])]
      .filter((lessonId) => validLessons.some((lesson) => String(lesson.id) === lessonId));
    const certificate = certificatesByEnrollment.get(enrollment.id);
    return {
      courseId: enrollment.course_id,
      title: course?.title || certificate?.course_title || "Course",
      totalLessons: validLessons.length,
      completedCount: completedLessonIds.length,
      completedLessonIds,
      certificate,
    };
  });
  const gpa = calculateRegisteredCourseCgpa(registeredCourses, quizAttempts);
  const completedChapters = registeredCourses
    .reduce((total, course) => total + course.completedCount, 0);
  const totalChapters = registeredCourses
    .reduce((total, course) => total + course.totalLessons, 0);
  const quizAttemptsByMonth = new Map();
  quizAttempts.forEach((attempt) => {
    const date = new Date(attempt?.created_at);
    const percentage = Number(attempt?.percentage);
    if (
      Number.isNaN(date.getTime()) ||
      !Number.isFinite(percentage) ||
      percentage < 0 ||
      percentage > 100
    ) return;
    const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    const month = quizAttemptsByMonth.get(monthKey) || { total: 0, count: 0 };
    month.total += percentage;
    month.count += 1;
    quizAttemptsByMonth.set(monthKey, month);
  });
  const quizTrend = [...quizAttemptsByMonth.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-8)
    .map(([monthKey, month]) => {
      const [year, monthNumber] = monthKey.split("-").map(Number);
      return {
        monthKey,
        label: new Intl.DateTimeFormat("en", { month: "short", year: "2-digit" })
          .format(new Date(Date.UTC(year, monthNumber - 1, 1))),
        score: Math.round(month.total / month.count),
        attemptCount: month.count,
      };
    });
  const certificateRows = [...certificatesByEnrollment.values()]
    .sort((left, right) => Date.parse(right.issued_at) - Date.parse(left.issued_at));

  return {
    courses: registeredCourses,
    certificates: certificateRows,
    completedCourses: certificateRows.length,
    completedChapters,
    totalChapters,
    cgpa: gpa.cgpa,
    quizTrend,
  };
};

export const calculateProfileGoalProgress = (goal, metrics) => {
  const target = Number(goal?.goal_target);
  if (!Number.isFinite(target) || target <= 0) return null;
  const currentValue = goal?.goal_type === "cgpa"
    ? metrics?.cgpa
    : goal?.goal_type === "courses"
      ? metrics?.completedCourses
      : goal?.goal_type === "chapters"
        ? metrics?.completedChapters
        : null;
  if (currentValue === null || currentValue === undefined || currentValue === "") return null;
  const current = Number(currentValue);
  if (!Number.isFinite(current) || current < 0) return null;
  return {
    current,
    target,
    percentage: Math.min(100, Math.round((current / target) * 100)),
  };
};

export const getStudentProfileCompletenessItems = (student, fallbackName = "") => {
  const items = [
    { key: "username", label: "Username", value: getUserDisplayName(student, fallbackName), editable: false },
    { key: "gender", label: "Gender", value: student?.gender, editable: false },
    { key: "date_of_birth", label: "Date of birth", value: student?.date_of_birth, editable: false },
    { key: "contact_email", label: "Contact email", value: student?.contact_email, editable: true },
    { key: "personal_contact", label: "Phone number", value: student?.personal_contact, editable: true },
  ];
  return items.map((item) => ({
    ...item,
    complete: String(item.value || "").trim() !== "",
  }));
};
