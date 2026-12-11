import { next } from "@vercel/functions";
import { isCountryBlocked } from "./src/utils/countryAccess.js";

const POLICY_CACHE_MS = 15_000;
let cachedPolicy = null;
let cacheExpiresAt = 0;
let pendingPolicyRequest = null;

async function loadCountryPolicy() {
  if (cachedPolicy && Date.now() < cacheExpiresAt) return cachedPolicy;
  if (pendingPolicyRequest) return pendingPolicyRequest;

  pendingPolicyRequest = (async () => {
    const supabaseUrl = String(process.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) {
      throw new Error("Supabase runtime configuration is missing.");
    }

    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/get_country_access_policy`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) {
      throw new Error(`Country access policy request failed (${response.status}).`);
    }

    const policy = await response.json();
    if (
      !policy ||
      typeof policy.enabled !== "boolean" ||
      !Array.isArray(policy.blockedCountryCodes)
    ) {
      throw new Error("Country access policy response is invalid.");
    }

    cachedPolicy = policy;
    cacheExpiresAt = Date.now() + POLICY_CACHE_MS;
    return policy;
  })();

  try {
    return await pendingPolicyRequest;
  } finally {
    pendingPolicyRequest = null;
  }
}

function serviceUnavailable() {
  return new Response("Country access could not be verified. Please try again later.", {
    status: 503,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export default async function proxy(request) {
  let policy;
  try {
    policy = await loadCountryPolicy();
  } catch (error) {
    console.error("Could not verify the country access policy:", error);
    return serviceUnavailable();
  }

  const visitorCountryCode = request.headers.get("x-vercel-ip-country");
  if (isCountryBlocked({ ...policy, visitorCountryCode })) {
    return new Response("Access to CampusGhana is blocked in your country.", {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return next();
}
