import { getValidInternationalPhone } from "./internationalPhone.js";

export const getStudentLoginEmail = (studentId) => {
  const normalizedId = String(studentId || "").trim().toUpperCase();
  if (!/^(?:CG-[A-Z]{2}\d{9,}|CG-\d{10}|\d{12})$/.test(normalizedId)) return null;
  return `student-${normalizedId}@students.campusghana.invalid`;
};

export function resolveStudentLoginIdentifier(value) {
  const identifier = String(value || "").trim();
  if (!identifier) return null;

  if (getStudentLoginEmail(identifier)) {
    return { type: "student-id", value: identifier.toUpperCase() };
  }

  const phone = getValidInternationalPhone(
    identifier,
    identifier.startsWith("+") ? undefined : "GH",
  );
  return phone ? { type: "phone", value: phone } : null;
}
