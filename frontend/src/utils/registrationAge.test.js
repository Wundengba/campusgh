import test from "node:test";
import assert from "node:assert/strict";
import {
  getLatestEligibleDateOfBirth,
  isEligibleRegistrationDateOfBirth,
} from "./registrationAge.js";

const TODAY = new Date(2026, 10, 24, 12);

test("allows registration on the 16th birthday and rejects the day before", () => {
  assert.equal(getLatestEligibleDateOfBirth(TODAY), "2010-11-24");
  assert.equal(isEligibleRegistrationDateOfBirth("2010-11-24", TODAY), true);
  assert.equal(isEligibleRegistrationDateOfBirth("2010-11-25", TODAY), false);
});

test("rejects invalid and future dates of birth", () => {
  assert.equal(isEligibleRegistrationDateOfBirth("2010-02-30", TODAY), false);
  assert.equal(isEligibleRegistrationDateOfBirth("not-a-date", TODAY), false);
  assert.equal(isEligibleRegistrationDateOfBirth("2026-11-25", TODAY), false);
});

test("handles leap-day registration cutoffs", () => {
  const leapDay = new Date(2024, 1, 29, 12);
  assert.equal(getLatestEligibleDateOfBirth(leapDay), "2008-02-29");
  assert.equal(isEligibleRegistrationDateOfBirth("2008-02-29", leapDay), true);
});
