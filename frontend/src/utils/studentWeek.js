const parseDate = (value, dateOnlyAtEnd = false) => {
  if (!value) return null;
  const text = String(value);
  const date = new Date(
    dateOnlyAtEnd && /^\d{4}-\d{2}-\d{2}$/.test(text)
      ? `${text}T23:59:59`
      : text,
  );
  return Number.isNaN(date.getTime()) ? null : date;
};

export function getStudentWeekWindow(now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const pastDueCutoff = new Date(start);
  pastDueCutoff.setDate(pastDueCutoff.getDate() - 7);
  return { start, end, pastDueCutoff };
}

export function buildStudentWeekItems(
  {
    assignments = [],
    tests = [],
    teamTasks = [],
    teamSessions = [],
    campusEvents = [],
    fees = [],
  } = {},
  now = new Date(),
) {
  const { start, end, pastDueCutoff } = getStudentWeekWindow(now);
  const currentTime = new Date(now);
  const items = [];
  const addItem = (item, date, { includeOverdue = false, futureOnly = false } = {}) => {
    if (!date || date >= end) return;
    if (futureOnly && date < currentTime) return;
    if (includeOverdue ? date < pastDueCutoff : date < start) return;
    items.push({ ...item, date, overdue: date < start });
  };

  assignments.forEach((assignment) => {
    if (["submitted", "completed"].includes(String(assignment.status || "").toLowerCase())) {
      return;
    }
    addItem(
      {
        id: `assignment-${assignment.record_key || assignment.id}`,
        kind: "assignment",
        title: assignment.title || "Assignment",
        detail: assignment.subject || "Personal assignment",
        tab: "assignments",
      },
      parseDate(assignment.due || assignment.due_date, true),
      { includeOverdue: true },
    );
  });

  tests.forEach((test) => {
    addItem(
      {
        id: `test-${test.id}`,
        kind: "test",
        title: test.title || "Live test",
        detail: test.subject || "Scheduled assessment",
        tab: "live-tests",
      },
      parseDate(test.start_time),
      { futureOnly: true },
    );
  });

  teamTasks.forEach((task) => {
    if (String(task.status || "").toLowerCase() !== "open") return;
    addItem(
      {
        id: `team-task-${task.id}`,
        kind: "team-task",
        title: task.title || "Study-team task",
        detail: "Study-team task",
        tab: "study-teams",
      },
      parseDate(task.due_at),
      { includeOverdue: true },
    );
  });

  teamSessions.forEach((session) => {
    addItem(
      {
        id: `team-session-${session.id}`,
        kind: "team-session",
        title: session.title || "Study-team session",
        detail: "Study-team session",
        tab: "study-teams",
      },
      parseDate(session.starts_at),
      { futureOnly: true },
    );
  });

  campusEvents.forEach((event) => {
    addItem(
      {
        id: `campus-event-${event.id}`,
        kind: "campus-event",
        title: event.title || "Campus event",
        detail: event.location || "Campus event",
        tab: "social",
      },
      parseDate(event.starts_at),
      { futureOnly: true },
    );
  });

  fees.forEach((fee) => {
    const balance = Math.max(
      (Number(fee.amount) || 0) - (Number(fee.paid) || 0),
      0,
    );
    if (!balance) return;
    addItem(
      {
        id: `fee-${fee.id || fee.student_id || fee.term || "balance"}`,
        kind: "fee",
        title: "Fee payment due",
        detail: `${fee.term || "School fees"} · GHS ${balance.toLocaleString()} outstanding`,
        tab: "pay-fees",
      },
      parseDate(fee.due_date || fee.due, true),
      { includeOverdue: true },
    );
  });

  return items.sort((left, right) => left.date - right.date);
}
