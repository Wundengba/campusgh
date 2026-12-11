const UNKNOWN = "Not recorded";

const cleanLabel = (value) => {
  const label = String(value ?? "").trim();
  return label || UNKNOWN;
};

const normalizeGender = (value) => {
  const label = cleanLabel(value);
  if (label === UNKNOWN) return label;
  const normalized = label.toLowerCase();
  if (["female", "f", "girl", "woman"].includes(normalized)) return "Female";
  if (["male", "m", "boy", "man"].includes(normalized)) return "Male";
  return "Other / self-described";
};

const getAge = (dateOfBirth, today) => {
  if (!dateOfBirth) return null;
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birthDate.getTime()) || birthDate > today) return null;

  let age = today.getFullYear() - birthDate.getFullYear();
  const beforeBirthday = today.getMonth() < birthDate.getMonth()
    || (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 ? age : null;
};

const ageBandFor = (dateOfBirth, today) => {
  const age = getAge(dateOfBirth, today);
  if (age === null) return UNKNOWN;
  if (age < 12) return "Under 12";
  if (age <= 14) return "12–14";
  if (age <= 17) return "15–17";
  if (age <= 24) return "18–24";
  return "25+";
};

const countBy = (rows, getLabel) => {
  const counts = new Map();
  rows.forEach((row) => {
    const label = getLabel(row);
    counts.set(label, (counts.get(label) || 0) + 1);
  });
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
};

export function summarizeStudentDemographics(rows = [], filters = {}, today = new Date()) {
  const students = rows.filter((student) => {
    if (student.deleted_at) return false;
    return (!filters.classLevel || cleanLabel(student.class) === filters.classLevel)
      && (!filters.gender || normalizeGender(student.gender) === filters.gender)
      && (!filters.enrollment || (student.enrolled ? "Enrolled" : "Not enrolled") === filters.enrollment);
  });

  const genderCounts = countBy(students, (student) => normalizeGender(student.gender));
  const classCounts = countBy(students, (student) => cleanLabel(student.class));
  const ageBandCounts = countBy(students, (student) => ageBandFor(student.date_of_birth, today));
  const enrolledCount = students.filter((student) => student.enrolled === true).length;
  const knownGenderCount = students.filter((student) => normalizeGender(student.gender) !== UNKNOWN).length;
  const knownBirthDateCount = students.filter((student) => getAge(student.date_of_birth, today) !== null).length;

  return {
    total: students.length,
    enrolled: enrolledCount,
    genderCounts,
    classCounts,
    ageBandCounts,
    coverage: [
      { label: "Gender", known: knownGenderCount },
      { label: "Date of birth", known: knownBirthDateCount },
    ].map((item) => ({
      ...item,
      percent: students.length ? Math.round((item.known / students.length) * 100) : 0,
    })),
  };
}

export function buildDemographicsCsv(summary) {
  const rows = [
    ["Dimension", "Category", "Students", "Share"],
    ...[
      ["Gender", summary.genderCounts],
      ["Class", summary.classCounts],
      ["Age band", summary.ageBandCounts],
    ].flatMap(([dimension, counts]) => counts.map(({ label, count }) => [
      dimension,
      label,
      count,
      summary.total ? `${Math.round((count / summary.total) * 100)}%` : "0%",
    ])),
  ];

  return rows.map((row) => row.map((value) => {
    const text = String(value ?? "");
    const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
}
