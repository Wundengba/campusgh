import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_LOGIN_PATH, isAdminLoginPath } from "./adminLoginRoute.js";

test("admin login has a stable route with an optional trailing slash", () => {
  assert.equal(ADMIN_LOGIN_PATH, "/admin-login");
  assert.equal(isAdminLoginPath("/admin-login"), true);
  assert.equal(isAdminLoginPath("/admin-login/"), true);
  assert.equal(isAdminLoginPath("/"), false);
});
