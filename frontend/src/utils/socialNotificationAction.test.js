import { strict as assert } from "node:assert";
import test from "node:test";
import { getSocialNotificationAction } from "./socialNotificationAction.js";

test("describes follow notifications in the social inbox", () => {
  assert.equal(
    getSocialNotificationAction({ event_type: "follow" }),
    "started following you",
  );
});
