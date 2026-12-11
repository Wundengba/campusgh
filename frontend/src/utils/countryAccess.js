const countryDisplayNames = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["en"], { type: "region" })
  : null;

const countryCodes = [];
for (let first = 65; first <= 90; first += 1) {
  for (let second = 65; second <= 90; second += 1) {
    const code = String.fromCharCode(first, second);
    const name = countryDisplayNames?.of(code) || code;
    if (name !== code && !/^unknown region$/i.test(name)) {
      countryCodes.push({ code, name });
    }
  }
}

export const COUNTRY_OPTIONS = Object.freeze(
  countryCodes.sort((left, right) => left.name.localeCompare(right.name)),
);

export function isCountryBlocked({
  enabled,
  blockedCountryCodes,
  visitorCountryCode,
}) {
  if (enabled !== true) return false;

  const visitorCode = String(visitorCountryCode || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(visitorCode) || !Array.isArray(blockedCountryCodes)) return false;

  return blockedCountryCodes.some(
    (code) => String(code || "").trim().toUpperCase() === visitorCode,
  );
}
