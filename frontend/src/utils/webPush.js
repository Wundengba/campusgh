export function urlBase64ToUint8Array(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("The browser push key is invalid.");
  }

  const padded = value.replace(/-/g, "+").replace(/_/g, "/")
    + "=".repeat((4 - (value.length % 4)) % 4);
  const decoded = globalThis.atob(padded);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index += 1) {
    bytes[index] = decoded.charCodeAt(index);
  }
  if (bytes.length !== 65 || bytes[0] !== 4) {
    throw new Error("The browser push key has an invalid format.");
  }
  return bytes;
}
