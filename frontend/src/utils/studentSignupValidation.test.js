import test from "node:test";
import assert from "node:assert/strict";
import {
  getStudentSignupDateOfBirthError,
  getStudentSignupUsernameError,
} from "./studentSignupValidation.js";

test("validates date of birth as the only student profile detail", () => {
  assert.equal(
    getStudentSignupDateOfBirthError({ dateOfBirth: "2000-01-01" }, new Date("2026-01-01")),
    "",
  );
  assert.match(
    getStudentSignupDateOfBirthError({}, new Date("2026-01-01")),
    /date of birth/i,
  );
});

test("rejects underage students", () => {
  assert.match(
    getStudentSignupDateOfBirthError(
      { dateOfBirth: "2015-01-01" },
      new Date("2026-01-01"),
    ),
    /at least 16/i,
  );
});

test("requires a username with the supported format", () => {
  assert.match(getStudentSignupUsernameError(""), /choose a username/i);
  assert.equal(getStudentSignupUsernameError("Ama_Student24"), "");
  assert.equal(getStudentSignupUsernameError("@Ama_Student24"), "");
});

test("rejects usernames outside the supported length and character set", () => {
  assert.match(getStudentSignupUsernameError("ab"), /3 to 24 characters/i);
  assert.match(getStudentSignupUsernameError("student.name"), /underscores/i);
  assert.match(getStudentSignupUsernameError("a".repeat(25)), /3 to 24 characters/i);
});
