import assert from "node:assert/strict";
import test from "node:test";
import { getAdminUserProfileSaveError } from "./adminUserProfileError.js";

test("explains duplicate student contact email errors without database details", () => {
  const message = getAdminUserProfileSaveError({
    code: "23505",
    message: 'duplicate key value violates unique constraint "students_contact_email_lower_uidx"',
  });

  assert.equal(
    message,
    "This contact email is already associated with another student account. Please use a different email address.",
  );
  assert.doesNotMatch(message, /constraint|23505|students_contact_email/i);
});

test("preserves messages for other profile-save errors", () => {
  assert.equal(
    getAdminUserProfileSaveError({ message: "The profile could not be found." }),
    "The profile could not be found.",
  );
  assert.equal(
    getAdminUserProfileSaveError({ code: "23505", message: "another unique conflict" }),
    "another unique conflict",
  );
});
