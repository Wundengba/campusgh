import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStudentCalendar,
  buildStudentWeekExport,
} from "./studentCalendar.js";

test("calendar export includes valid upcoming event fields and escapes text", () => {
  const calendar = buildStudentCalendar(
    [{
      id: "assignment-a1",
      title: "Maths, revision; part 1",
      detail: "Bring pencil\nand notes",
      date: new Date("2026-11-25T10:30:00.000Z"),
    }],
    new Date("2026-11-24T12:00:00.000Z"),
  );

  assert.match(calendar, /DTSTART:20261125T103000Z/);
  assert.match(calendar, /SUMMARY:Maths\\, revision\\; part 1/);
  assert.match(calendar, /DESCRIPTION:Bring pencil\\nand notes/);
  assert.ok(calendar.endsWith("END:VCALENDAR\r\n"));
});

test("calendar export skips malformed entries", () => {
  const calendar = buildStudentCalendar([
    { id: "missing-date", title: "No date" },
    { id: "missing-title", date: "2026-11-25T00:00:00Z" },
  ]);
  assert.equal(calendar.split("BEGIN:VEVENT").length, 1);
});

test("week export includes only the selected account's week data", () => {
  const exported = buildStudentWeekExport({
    studentData: {
      full_name: "Student Name",
      index: "STU-1",
      school_name: "Legacy school value",
      private_field: "must not be included",
    },
    assignments: [{ title: "Revision", due: "2026-11-25", status: "pending" }],
    scheduledItems: { tests: [{ title: "Maths", start_time: "2026-11-26T09:00:00Z" }] },
    fees: [{ term: "Term 1", amount: "20", paid: "5", due: "2026-11-27" }],
    exportedAt: new Date("2026-11-24T12:00:00.000Z"),
  });

  assert.deepEqual(exported.student, {
    name: "Student Name",
    studentId: "STU-1",
  });
  assert.equal(exported.assignments[0].title, "Revision");
  assert.equal(exported.schedule.tests[0].title, "Maths");
  assert.equal(exported.fees[0].amount, 20);
  assert.equal("private_field" in exported.student, false);
  assert.equal("school" in exported.student, false);
});
