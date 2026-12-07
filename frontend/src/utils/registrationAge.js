export const MINIMUM_REGISTRATION_AGE = 16;

export const getLatestEligibleDateOfBirth = (today = new Date()) => {
  const cutoff = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - MINIMUM_REGISTRATION_AGE);
  return cutoff.toISOString().slice(0, 10);
};

export const isEligibleRegistrationDateOfBirth = (dateOfBirth, today = new Date()) => {
  if (typeof dateOfBirth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    return false;
  }
  const parsedDateOfBirth = new Date(`${dateOfBirth}T00:00:00.000Z`);
  return !Number.isNaN(parsedDateOfBirth.getTime())
    && parsedDateOfBirth.toISOString().slice(0, 10) === dateOfBirth
    && dateOfBirth <= getLatestEligibleDateOfBirth(today);
};
