import test from "node:test";
import assert from "node:assert/strict";
import { getStudentSignupDetailsError } from "./studentSignupValidation.js";

const regions = [{ name: "Ashanti" }];
const validForm = {
  fullName: "Ama Mensah",
  gender: "Female",
  dateOfBirth: "2000-01-01",
  region: "Ashanti",
};

test("validates all required student signup fields", () => {
  assert.equal(getStudentSignupDetailsError(validForm, regions, new Date("2026-01-01")), "");
  assert.match(
    getStudentSignupDetailsError({ ...validForm, fullName: "" }, regions, new Date("2026-01-01")),
    /full name/i,
  );
  assert.match(
    getStudentSignupDetailsError({ ...validForm, gender: "" }, regions, new Date("2026-01-01")),
    /gender/i,
  );
  assert.match(
    getStudentSignupDetailsError({ ...validForm, region: "" }, regions, new Date("2026-01-01")),
    /region/i,
  );
});

test("rejects underage students", () => {
  assert.match(
    getStudentSignupDetailsError(
      { ...validForm, dateOfBirth: "2015-01-01" },
      regions,
      new Date("2026-01-01"),
    ),
    /at least 16/i,
  );
});
