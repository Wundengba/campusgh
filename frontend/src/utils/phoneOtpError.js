export function getPhoneOtpErrorMessage(error, shouldCreateUser) {
  const message = String(error?.message || error || "").toLowerCase();

  if (/unsupported phone provider|phone.*not enabled|sms.*not (?:enabled|configured)|sms provider|sms gateway|sms hook|webhook/.test(message)) {
    return "We’re unable to send a verification code right now. Please try again later or contact CampusGhana support for assistance.";
  }

  if (/signups not allowed for otp/.test(message)) {
    return shouldCreateUser
      ? "Phone signups are disabled in Supabase Auth. Enable signups and configure SMS delivery to continue."
      : "No account was found for this phone number. Choose Create an account to register.";
  }

  return "SMS delivery could not be confirmed. Please try again.";
}

export function mayHaveDeliveredPhoneOtp(error) {
  const message = String(error?.message || error || "").toLowerCase();
  return !/unsupported phone provider|phone.*not enabled|sms.*not (?:enabled|configured)|signups not allowed for otp/.test(message);
}
