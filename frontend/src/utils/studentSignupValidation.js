import {
  isEligibleRegistrationDateOfBirth,
  MINIMUM_REGISTRATION_AGE,
} from "./registrationAge.js";
export function getStudentSignupDetailsError(form, regions, today) {
  const fullName = String(form.fullName || "").trim();
  if (fullName.length < 2 || fullName.length > 120) {
    return "Enter a full name between 2 and 120 characters.";
  }
  if (!["Male", "Female"].includes(form.gender)) {
    return "Choose Male or Female for gender.";
  }
  if (!form.dateOfBirth) return "Enter your date of birth.";
  if (!isEligibleRegistrationDateOfBirth(form.dateOfBirth, today)) {
    return `You must be at least ${MINIMUM_REGISTRATION_AGE} years old to create an account.`;
  }
  if (!Array.isArray(regions) || !regions.some((region) => region.name === form.region)) {
    return "Choose a valid Ghana region.";
  }
  return "";
}
