import assert from "node:assert/strict";
import test from "node:test";
import {
  getPhoneOtpErrorMessage,
  mayHaveDeliveredPhoneOtp,
} from "./phoneOtpError.js";

test("does not expose phone verification configuration details", () => {
  const message = getPhoneOtpErrorMessage(
    { message: "Unsupported phone provider" },
    true,
  );
  assert.match(message, /try again later or contact CampusGhana support/);
  assert.doesNotMatch(message, /Supabase|SMS|configured/i);
});

test("distinguishes disabled phone signup from an unknown sign-in number", () => {
  assert.match(
    getPhoneOtpErrorMessage({ message: "Signups not allowed for otp" }, true),
    /Phone signups are disabled/,
  );
  assert.match(
    getPhoneOtpErrorMessage({ message: "Signups not allowed for otp" }, false),
    /No account was found for this phone number/,
  );
});

test("keeps SMS hook delivery errors safe for users", () => {
  const message = getPhoneOtpErrorMessage(
    { message: "SMS gateway could not send the verification message." },
    true,
  );
  assert.match(message, /try again later or contact CampusGhana support/);
  assert.doesNotMatch(message, /gateway|provider|key|configured/i);
});

test("uses neutral recovery guidance for unclassified send errors", () => {
  const message = getPhoneOtpErrorMessage(
    { message: "Invalid payload sent to hook" },
    true,
  );
  assert.match(message, /SMS delivery could not be confirmed/);
  assert.match(message, /try again/);
  assert.doesNotMatch(message, /check the phone number|I received a code/i);
});

test("identifies send errors whose delivery outcome is uncertain", () => {
  assert.equal(mayHaveDeliveredPhoneOtp({ message: "Invalid payload sent to hook" }), true);
  assert.equal(mayHaveDeliveredPhoneOtp({ message: "Phone rate limit exceeded" }), true);
});

test("identifies errors where phone auth is definitely unavailable", () => {
  assert.equal(mayHaveDeliveredPhoneOtp({ message: "Unsupported phone provider" }), false);
  assert.equal(mayHaveDeliveredPhoneOtp({ message: "Signups not allowed for otp" }), false);
});
