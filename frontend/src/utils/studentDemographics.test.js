import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDemographicsCsv,
  summarizeStudentDemographics,
} from "./studentDemographics.js";

const TODAY = new Date("2026-11-24T12:00:00");
const STUDENTS = [
  { region: "Ashanti", district: "Kumasi", class: "SHS 1", gender: "Female", date_of_birth: "2010-11-24", enrolled: true },
  { region: "Ashanti", district: "Kumasi", class: "SHS 1", gender: "Male", date_of_birth: "2008-11-25", enrolled: false },
  { region: null, district: null, class: "JHS 2", gender: null, date_of_birth: null, enrolled: true },
  { region: "Central", district: "Cape Coast", class: "JHS 2", gender: "Other", date_of_birth: "2027-01-01", enrolled: true },
  { region: "Volta", district: "Ho", class: "SHS 2", gender: "Male", date_of_birth: "2000-01-01", enrolled: true, deleted_at: "2026-01-01" },
];

test("summarizes live student demographics without counting deleted or future-dated profiles", () => {
  const summary = summarizeStudentDemographics(STUDENTS, {}, TODAY);
  assert.equal(summary.total, 4);
  assert.equal(summary.enrolled, 3);
  assert.deepEqual(summary.genderCounts, [
    { label: "Female", count: 1 },
    { label: "Male", count: 1 },
    { label: "Not recorded", count: 1 },
    { label: "Other / self-described", count: 1 },
  ]);
  assert.deepEqual(summary.ageBandCounts, [
    { label: "15–17", count: 2 },
    { label: "Not recorded", count: 2 },
  ]);
  assert.equal(summary.coverage.find((item) => item.label === "Gender").percent, 75);
});

test("applies remaining demographic filters before calculating chart values", () => {
  const summary = summarizeStudentDemographics(STUDENTS, {
    classLevel: "SHS 1",
    enrollment: "Enrolled",
  }, TODAY);
  assert.equal(summary.total, 1);
  assert.equal(summary.enrolled, 1);
  assert.equal("regionCounts" in summary, false);
  assert.equal("districtCounts" in summary, false);
});

test("exports aggregated CSV with formula-injection-safe category values", () => {
  const summary = summarizeStudentDemographics([
    { region: "Ashanti", class: "=cmd", gender: "F", enrolled: true },
  ], {}, TODAY);
  const csv = buildDemographicsCsv(summary);
  assert.match(csv, /"'=cmd"/);
  assert.doesNotMatch(csv, /Region|District/);
  assert.doesNotMatch(csv, /date_of_birth|full_name|index_number/);
});
