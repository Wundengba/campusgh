import assert from "node:assert/strict";
import test from "node:test";
import { getSupabaseFunctionErrorMessage } from "./supabaseFunctionError.js";

test("uses a function's user-facing error response", async () => {
  const response = new Response(JSON.stringify({ error: "Could not restore sign-in access." }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });

  assert.equal(
    await getSupabaseFunctionErrorMessage({
      message: "Edge Function returned a non-2xx status code",
      context: response,
    }, "Fallback"),
    "Could not restore sign-in access.",
  );
});

test("falls back when the function response has no readable error", async () => {
  const response = new Response("Unexpected response", { status: 500 });

  assert.equal(
    await getSupabaseFunctionErrorMessage({
      message: "Edge Function returned a non-2xx status code",
      context: response,
    }, "Fallback"),
    "Edge Function returned a non-2xx status code",
  );
});
