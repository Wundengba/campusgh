import assert from "node:assert/strict";
import test from "node:test";
import {
  getStudentLoginEmail,
  resolveStudentLoginIdentifier,
} from "./studentIdAuth.js";

test("builds the provisioned Supabase alias from supported Student ID formats", () => {
  assert.equal(
    getStudentLoginEmail("cg-ab123456789"),
    "student-CG-AB123456789@students.campusghana.invalid",
  );
  assert.equal(
    getStudentLoginEmail("cg-na011226001"),
    "student-CG-NA011226001@students.campusghana.invalid",
  );
  assert.equal(
    getStudentLoginEmail(" CG-1234567890 "),
    "student-CG-1234567890@students.campusghana.invalid",
  );
  assert.equal(
    getStudentLoginEmail("123456789012"),
    "student-123456789012@students.campusghana.invalid",
  );
});

test("rejects malformed Student IDs without constructing a login alias", () => {
  assert.equal(getStudentLoginEmail(""), null);
  assert.equal(getStudentLoginEmail("CG-LOCAL-TEST"), null);
  assert.equal(getStudentLoginEmail("CG-AB123"), null);
  assert.equal(getStudentLoginEmail(null), null);
});

test("resolves Student IDs and Ghana phone numbers from one sign-in identifier", () => {
  assert.deepEqual(resolveStudentLoginIdentifier("cg-ab123456789"), {
    type: "student-id",
    value: "CG-AB123456789",
  });
  assert.deepEqual(resolveStudentLoginIdentifier("0241234567"), {
    type: "phone",
    value: "+233241234567",
  });
  assert.deepEqual(resolveStudentLoginIdentifier("+12025550123"), {
    type: "phone",
    value: "+12025550123",
  });
  assert.equal(resolveStudentLoginIdentifier("not-a-student-or-phone"), null);
});
