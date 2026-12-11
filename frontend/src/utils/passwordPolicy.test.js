import test from "node:test";
import assert from "node:assert/strict";
import {
  getPasswordLengthError,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "./passwordPolicy.js";

test("password policy accepts values within the shared length limits", () => {
  assert.equal(getPasswordLengthError("a".repeat(PASSWORD_MIN_LENGTH)), "");
  assert.equal(getPasswordLengthError("a".repeat(PASSWORD_MAX_LENGTH)), "");
});

test("password policy rejects values outside the shared length limits", () => {
  assert.match(getPasswordLengthError("a".repeat(PASSWORD_MIN_LENGTH - 1)), /at least 10/);
  assert.match(getPasswordLengthError("a".repeat(PASSWORD_MAX_LENGTH + 1)), /no more than 128/);
  assert.match(getPasswordLengthError(null), /at least 10/);
});
