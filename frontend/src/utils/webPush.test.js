import test from "node:test";
import assert from "node:assert/strict";
import { urlBase64ToUint8Array } from "./webPush.js";

test("decodes a valid P-256 application server key", () => {
  const bytes = new Uint8Array(65);
  bytes[0] = 4;
  bytes[64] = 1;
  const encoded = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

  const decoded = urlBase64ToUint8Array(encoded);
  assert.equal(decoded.length, 65);
  assert.equal(decoded[0], 4);
  assert.equal(decoded[64], 1);
});

test("rejects malformed or wrong-sized VAPID keys", () => {
  assert.throws(() => urlBase64ToUint8Array("not a key"));
  const wrongSize = btoa("short")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  assert.throws(() => urlBase64ToUint8Array(wrongSize), /invalid format/i);
});
