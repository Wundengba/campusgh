export const getAdminUserProfileSaveError = (error) => {
  const errorDetails = [error?.constraint, error?.message, error?.details]
    .filter((value) => typeof value === "string")
    .join(" ");

  if (
    error?.code === "23505" &&
    errorDetails.includes("students_contact_email_lower_uidx")
  ) {
    return "This contact email is already associated with another student account. Please use a different email address.";
  }

  return error?.message || "The user profile could not be updated.";
};
