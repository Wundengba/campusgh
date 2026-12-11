import "../styles/studentProductivity.css";

export default function StudentLearningJourney({
  courseProgressSummary,
  visibility = {},
  onOpenCourses,
  onOpenStudyContent,
  onOpenAssignments,
  onOpenLiveTests,
  onOpenResults,
}) {
  const currentCourse = courseProgressSummary?.progressItems?.find(
    (course) => Number(course.percent) < 100,
  );
  const steps = [
    visibility.courses !== false && {
      key: "courses",
      number: "01",
      title: currentCourse ? `Continue ${currentCourse.title}` : "Choose a course",
      description: currentCourse
        ? `${Math.max(0, Math.min(100, Number(currentCourse.percent) || 0))}% complete`
        : "Learn in short lessons and keep your progress.",
      onClick: onOpenCourses,
    },
    visibility["study-content"] !== false && {
      key: "study-content",
      number: "02",
      title: "Study library",
      description: "Review notes and topic resources.",
      onClick: onOpenStudyContent,
    },
    visibility.assignments !== false && {
      key: "assignments",
      number: "03",
      title: "Plan practice",
      description: "Add assignments and set a due date.",
      onClick: onOpenAssignments,
    },
    visibility["live-tests"] !== false && {
      key: "live-tests",
      number: "04",
      title: "Check your understanding",
      description: "Take a live test when one is available.",
      onClick: onOpenLiveTests,
    },
    visibility.results !== false && {
      key: "results",
      number: "05",
      title: "Review progress",
      description: "Use results to decide what to study next.",
      onClick: onOpenResults,
    },
  ].filter(Boolean);

  if (!steps.length) return null;

  return (
    <section className="student-learning-journey" aria-labelledby="student-learning-journey-title">
      <div className="student-productivity-section-heading">
        <div>
          <span>YOUR LEARNING PATH</span>
          <h2 id="student-learning-journey-title">Learn, practice, review</h2>
        </div>
      </div>
      <div className="student-learning-steps">
        {steps.map((step) => (
          <button key={step.key} type="button" className="student-learning-step" onClick={step.onClick}>
            <span className="student-learning-step-number">{step.number}</span>
            <strong>{step.title}</strong>
            <span>{step.description}</span>
            <span className="student-more-open">Open <span aria-hidden="true">→</span></span>
          </button>
        ))}
      </div>
    </section>
  );
}
