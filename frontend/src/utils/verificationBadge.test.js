import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchStudentVerificationFlags,
  isVerificationBadgeEligible,
} from "./verificationBadge.js";

test("does not badge a confirmed student without an approved application", () => {
  assert.equal(isVerificationBadgeEligible(false, "confirmed"), false);
});

test("badges a student with an approved verification application", () => {
  assert.equal(isVerificationBadgeEligible(true, "confirmed"), true);
});

test("does not badge a suspended student even if an application was approved", () => {
  assert.equal(isVerificationBadgeEligible(true, "suspended"), false);
});

test("badges a manually verified student without an application", () => {
  assert.equal(isVerificationBadgeEligible(false, "active", true), true);
});

test("does not badge a suspended student with manual verification", () => {
  assert.equal(isVerificationBadgeEligible(false, "suspended", true), false);
});

test("loads deduplicated verification flags for the requested users", async () => {
  let rpcRequest;
  const flags = await fetchStudentVerificationFlags({
    rpc: async (name, args) => {
      rpcRequest = { name, args };
      return {
        data: [{
          user_id: "student-user",
          is_manually_verified: true,
          has_approved_application: false,
          is_verified: true,
        }],
        error: null,
      };
    },
  }, ["student-user", "student-user"]);

  assert.deepEqual(rpcRequest, {
    name: "get_student_verification_flags",
    args: { p_user_ids: ["student-user"] },
  });
  assert.equal(flags.get("student-user").isVerified, true);
  assert.equal(flags.get("student-user").isManuallyVerified, true);
});
