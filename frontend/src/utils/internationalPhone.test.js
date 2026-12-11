import test from "node:test";
import assert from "node:assert/strict";
import {
  getValidInternationalPhone,
  PHONE_COUNTRIES,
} from "./internationalPhone.js";

test("normalizes national numbers using the selected calling country", () => {
  assert.equal(getValidInternationalPhone("024 123 4567", "GH"), "+233241234567");
  assert.equal(getValidInternationalPhone("0241234567", "GH"), "+233241234567");
  assert.equal(getValidInternationalPhone("(202) 555-0123", "US"), "+12025550123");
});

test("rejects malformed or impossible phone numbers", () => {
  assert.equal(getValidInternationalPhone("not a phone", "GH"), "");
  assert.equal(getValidInternationalPhone("123", "US"), "");
});

test("includes Ghana and international calling codes in the selector data", () => {
  assert.deepEqual(
    PHONE_COUNTRIES.find((entry) => entry.country === "GH"),
    { country: "GH", callingCode: "233", name: "Ghana" },
  );
  assert.ok(PHONE_COUNTRIES.some((entry) => entry.country === "US"));
});
