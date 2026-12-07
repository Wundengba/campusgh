import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

const regionNames = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["en"], { type: "region" })
  : null;

export const PHONE_COUNTRIES = getCountries()
  .map((country) => ({
    country,
    callingCode: getCountryCallingCode(country),
    name: regionNames?.of(country) || country,
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export function getValidInternationalPhone(value, country) {
  const parsed = parsePhoneNumberFromString(String(value || "").trim(), country);
  return parsed?.isValid() ? parsed.number : "";
}
