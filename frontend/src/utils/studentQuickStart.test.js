import test from "node:test";
import assert from "node:assert/strict";
import {
  readQuickStartDismissal,
  saveQuickStartDismissal,
} from "./studentQuickStart.js";

test("quick-start dismissal is scoped to the signed-in user", () => {
  const originalStorage = globalThis.localStorage;
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };

  try {
    assert.equal(saveQuickStartDismissal("student-a"), true);
    assert.equal(readQuickStartDismissal("student-a").dismissed, true);
    assert.equal(readQuickStartDismissal("student-b").dismissed, false);
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});

test("quick-start dismissal reports browser storage failures", () => {
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem() {
      throw new Error("storage unavailable");
    },
    setItem() {
      throw new Error("storage unavailable");
    },
  };

  try {
    assert.match(readQuickStartDismissal("student-a").error, /could not be read/i);
    assert.throws(() => saveQuickStartDismissal("student-a"), /storage unavailable/);
  } finally {
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});
