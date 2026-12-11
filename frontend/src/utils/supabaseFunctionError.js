export const getSupabaseFunctionErrorMessage = async (error, fallback) => {
  const response = error?.context;
  if (response instanceof Response) {
    const responseBody = await response.clone().json().catch(() => null);
    if (typeof responseBody?.error === "string" && responseBody.error.trim()) {
      return responseBody.error;
    }
  }

  return error?.message || fallback;
};
