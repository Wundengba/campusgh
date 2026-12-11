import { getUserDisplayName } from "./userDisplayName.js";

const escapeIcsText = (value) => String(value ?? "")
  .replace(/\\/g, "\\\\")
  .replace(/\r?\n/g, "\\n")
  .replace(/,/g, "\\,")
  .replace(/;/g, "\\;");

const formatIcsDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
};

export function buildStudentCalendar(items = [], now = new Date()) {
  const stamp = formatIcsDate(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Campus Ghana//Student Calendar//EN",
    "CALSCALE:GREGORIAN",
  ];

  for (const item of items) {
    const start = formatIcsDate(item.date);
    if (!start || !item.id || !item.title) continue;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(item.id)}@campusghana`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `SUMMARY:${escapeIcsText(item.title)}`,
      `DESCRIPTION:${escapeIcsText(item.detail || "")}`,
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function buildStudentWeekExport({
  studentData,
  assignments = [],
  scheduledItems = {},
  fees = [],
  exportedAt = new Date(),
} = {}) {
  return {
    exportedAt: exportedAt.toISOString(),
    student: {
      name: getUserDisplayName(studentData) || null,
      studentId: studentData?.index || studentData?.index_number || null,
    },
    assignments: assignments.map((assignment) => ({
      title: assignment.title || "",
      subject: assignment.subject || "",
      due: assignment.due || assignment.due_date || null,
      status: assignment.status || "pending",
    })),
    schedule: Object.fromEntries(
      Object.entries(scheduledItems).map(([kind, items]) => [
        kind,
        (items || []).map((item) => ({
          title: item.title || "",
          subject: item.subject || "",
          startsAt: item.start_time || item.starts_at || null,
          dueAt: item.due_at || null,
          location: item.location || null,
        })),
      ]),
    ),
    fees: fees.map((fee) => ({
      term: fee.term || null,
      amount: Number(fee.amount) || 0,
      paid: Number(fee.paid) || 0,
      due: fee.due_date || fee.due || null,
    })),
  };
}

export function downloadTextFile(filename, contents, type) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
