import test from "node:test";
import assert from "node:assert/strict";
import {
  getUserDisplayName,
  withUsernameAsDisplayName,
} from "./userDisplayName.js";

test("prefers usernames over saved display and legal names", () => {
  assert.equal(
    getUserDisplayName({
      username: "@campus_user",
      display_name: "Old display",
      full_name: "Student Name",
    }),
    "campus_user",
  );
});

test("keeps a non-student display name when no username exists", () => {
  assert.equal(
    getUserDisplayName({ display_name: "Campus Admin", full_name: "Admin Name" }),
    "Campus Admin",
  );
  assert.equal(getUserDisplayName({}, "Account"), "Account");
});

test("normalizes social profile display names to their usernames", () => {
  const profile = { username: "campus_user", display_name: "Old display" };
  assert.deepEqual(withUsernameAsDisplayName(profile), {
    username: "campus_user",
    display_name: "campus_user",
  });
  assert.equal(withUsernameAsDisplayName(null), null);
});
