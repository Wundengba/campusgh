import test from "node:test";
import assert from "node:assert/strict";
import proxy from "./proxy.js";

test("Vercel middleware blocks selected countries and continues other requests", async () => {
  const originalFetch = globalThis.fetch;
  const originalSupabaseUrl = process.env.VITE_SUPABASE_URL;
  const originalAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = "https://example.supabase.co";
  process.env.VITE_SUPABASE_ANON_KEY = "test-anon-key";
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://example.supabase.co/rest/v1/rpc/get_country_access_policy");
    assert.equal(options.method, "POST");
    return new Response(
      JSON.stringify({ enabled: true, blockedCountryCodes: ["GH"] }),
      { headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const blockedResponse = await proxy(
      new Request("https://campus-ghana.vercel.app/", {
        headers: { "x-vercel-ip-country": "GH" },
      }),
    );
    assert.equal(blockedResponse.status, 403);

    const otherCountryResponse = await proxy(
      new Request("https://campus-ghana.vercel.app/", {
        headers: { "x-vercel-ip-country": "US" },
      }),
    );
    assert.equal(otherCountryResponse.headers.get("x-middleware-next"), "1");

    const unknownCountryResponse = await proxy(
      new Request("https://campus-ghana.vercel.app/"),
    );
    assert.equal(unknownCountryResponse.headers.get("x-middleware-next"), "1");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalSupabaseUrl === undefined) {
      delete process.env.VITE_SUPABASE_URL;
    } else {
      process.env.VITE_SUPABASE_URL = originalSupabaseUrl;
    }
    if (originalAnonKey === undefined) {
      delete process.env.VITE_SUPABASE_ANON_KEY;
    } else {
      process.env.VITE_SUPABASE_ANON_KEY = originalAnonKey;
    }
  }
});
