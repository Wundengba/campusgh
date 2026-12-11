import test from "node:test";
import assert from "node:assert/strict";
import { COUNTRY_OPTIONS, isCountryBlocked } from "./countryAccess.js";

test("country blocking is inactive unless explicitly enabled", () => {
  assert.equal(isCountryBlocked({ enabled: false, blockedCountryCodes: ["GH"], visitorCountryCode: "GH" }), false);
  assert.equal(isCountryBlocked({ enabled: true, blockedCountryCodes: ["GH"], visitorCountryCode: "gh" }), true);
});

test("enabled country blocking allows countries not selected by the admin", () => {
  assert.equal(isCountryBlocked({ enabled: true, blockedCountryCodes: ["GH"], visitorCountryCode: "US" }), false);
  assert.equal(isCountryBlocked({ enabled: true, blockedCountryCodes: [], visitorCountryCode: "GH" }), false);
});

test("missing and unclassified visitor locations are not treated as blocked countries", () => {
  assert.equal(isCountryBlocked({ enabled: true, blockedCountryCodes: ["GH"], visitorCountryCode: null }), false);
  assert.equal(isCountryBlocked({ enabled: true, blockedCountryCodes: ["GH"], visitorCountryCode: "XX" }), false);
});

test("country selection options include standard ISO region codes with readable labels", () => {
  assert.ok(COUNTRY_OPTIONS.some(({ code, name }) => code === "GH" && name === "Ghana"));
  assert.ok(COUNTRY_OPTIONS.some(({ code }) => code === "US"));
});
