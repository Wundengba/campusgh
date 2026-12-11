import assert from "node:assert/strict";
import test from "node:test";
import { getPwaInstallInstructions } from "./pwaInstall.js";

test("provides PWA installation instructions for common device types", () => {
  assert.match(getPwaInstallInstructions("iPhone"), /Share button.*Add to Home Screen/);
  assert.match(getPwaInstallInstructions("Android"), /browser menu.*Install app/);
  assert.match(getPwaInstallInstructions("Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/605.1"), /Add to Dock/);
  assert.match(getPwaInstallInstructions("Mozilla/5.0 Chrome/120"), /install icon.*address bar/);
  assert.match(getPwaInstallInstructions("Firefox"), /Chrome or Edge.*Safari on iPhone, iPad, or Mac/);
});

test("recognizes iPadOS desktop-style user agents", () => {
  assert.match(
    getPwaInstallInstructions("Mozilla/5.0 (Macintosh)", "MacIntel", 5),
    /Share button.*Add to Home Screen/,
  );
});

test("directs embedded Electron browsers to a browser that supports PWA installation", () => {
  assert.match(
    getPwaInstallInstructions("Mozilla/5.0 Chrome/150.0.0.0 Electron/43.0.0.0 Code/1.149.0"),
    /in-app browser can't install.*open the site in Chrome or Edge/i,
  );
});
