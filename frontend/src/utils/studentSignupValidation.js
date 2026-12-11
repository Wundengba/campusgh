import {
  isEligibleRegistrationDateOfBirth,
  MINIMUM_REGISTRATION_AGE,
} from "./registrationAge.js";
export function getStudentSignupDateOfBirthError(form, today) {
  if (!form.dateOfBirth) return "Enter your date of birth.";
  if (!isEligibleRegistrationDateOfBirth(form.dateOfBirth, today)) {
    return `You must be at least ${MINIMUM_REGISTRATION_AGE} years old to create an account.`;
  }
  return "";
}

export function getStudentSignupUsernameError(value) {
  const username = String(value || "").trim().replace(/^@/, "");
  if (!username) return "Choose a username.";
  if (!/^[a-z0-9_]{3,24}$/i.test(username)) {
    return "Username must be 3 to 24 characters and use only letters, numbers, and underscores.";
  }
  return "";
}
