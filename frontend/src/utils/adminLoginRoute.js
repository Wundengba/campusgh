export const ADMIN_LOGIN_PATH = "/admin-login";

export const isAdminLoginPath = (pathname) =>
  String(pathname || "").replace(/\/+$/, "") === ADMIN_LOGIN_PATH;
