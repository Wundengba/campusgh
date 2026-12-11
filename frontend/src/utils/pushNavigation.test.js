import test from "node:test";
import assert from "node:assert/strict";
import { getPushNavigationTarget } from "./pushNavigation.js";

test("accepts supported push destinations", () => {
  for (const target of ["announcements", "chats", "profile", "social"]) {
    assert.equal(getPushNavigationTarget(target), target);
  }
});

test("rejects unknown and non-string push destinations", () => {
  for (const target of ["admin", "../profile", null, undefined, 7]) {
    assert.equal(getPushNavigationTarget(target), null);
  }
});
