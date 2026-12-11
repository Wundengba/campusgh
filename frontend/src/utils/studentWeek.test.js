import assert from "node:assert/strict";
import test from "node:test";
import { buildStudentWeekItems, getStudentWeekWindow } from "./studentWeek.js";

test("builds a week window starting at local midnight", () => {
  const { start, end } = getStudentWeekWindow(new Date("2026-11-20T15:30:00"));
  assert.equal(start.getHours(), 0);
  assert.equal(start.getMinutes(), 0);
  assert.equal(end.getDate(), 27);
});

test("collects upcoming work and excludes completed, invalid, and out-of-range items", () => {
  const now = new Date("2026-11-20T12:00:00");
  const items = buildStudentWeekItems(
    {
      assignments: [
        { id: "due", title: "Essay", due: "2026-11-22", status: "pending" },
        { id: "done", title: "Finished", due: "2026-11-22", status: "submitted" },
        { id: "bad", title: "No date", due: "not-a-date", status: "pending" },
      ],
      tests: [
        { id: "test", title: "Science", start_time: "2026-11-23T09:00:00" },
        { id: "old-test", title: "Old test", start_time: "2026-11-10T09:00:00" },
      ],
      teamTasks: [
        { id: "task", title: "Group notes", due_at: "2026-11-21T17:00:00", status: "open" },
        { id: "closed", title: "Closed task", due_at: "2026-11-21T17:00:00", status: "completed" },
      ],
      teamSessions: [
        { id: "session", title: "Revision", starts_at: "2026-11-24T10:00:00" },
      ],
      campusEvents: [
        { id: "event", title: "Campus fair", starts_at: "2026-11-25T10:00:00" },
      ],
      fees: [
        { id: "fee", amount: 100, paid: 25, due_date: "2026-11-26" },
        { id: "paid", amount: 100, paid: 100, due_date: "2026-11-26" },
      ],
    },
    now,
  );

  assert.deepEqual(
    items.map((item) => item.kind),
    ["team-task", "assignment", "test", "team-session", "campus-event", "fee"],
  );
  assert.equal(items.find((item) => item.kind === "fee").detail.includes("75"), true);
});

test("keeps recent overdue work visible but drops older overdue work", () => {
  const items = buildStudentWeekItems(
    {
      assignments: [
        { id: "recent", title: "Recent", due: "2026-11-18", status: "pending" },
        { id: "old", title: "Old", due: "2026-11-01", status: "pending" },
      ],
    },
    new Date("2026-11-20T12:00:00"),
  );

  assert.deepEqual(items.map((item) => item.id), ["assignment-recent"]);
  assert.equal(items[0].overdue, true);
});

test("does not list scheduled events that have already started today", () => {
  const items = buildStudentWeekItems(
    {
      tests: [
        { id: "past", title: "Earlier today", start_time: "2026-11-20T09:00:00" },
        { id: "future", title: "Later today", start_time: "2026-11-20T15:00:00" },
      ],
      teamSessions: [
        { id: "past-session", title: "Earlier session", starts_at: "2026-11-20T08:00:00" },
      ],
    },
    new Date("2026-11-20T12:00:00"),
  );

  assert.deepEqual(items.map((item) => item.id), ["test-future"]);
});
