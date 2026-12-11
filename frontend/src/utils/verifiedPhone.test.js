import test from "node:test";
import assert from "node:assert/strict";
import { normalizeVerifiedAuthPhone } from "./verifiedPhone.js";

test("normalizes verified Supabase Auth phone formats before account setup", () => {
  for (const phone of [
    "+233241234567",
    "+233 24 123 4567",
    "233241234567",
    "0241234567",
    "024 123 4567",
    "00233241234567",
  ]) {
    assert.equal(normalizeVerifiedAuthPhone(phone), "+233241234567");
  }
});

test("preserves valid international E.164 values and rejects malformed values", () => {
  assert.equal(normalizeVerifiedAuthPhone("+12025550123"), "+12025550123");
  assert.equal(normalizeVerifiedAuthPhone("not a phone"), "");
});
