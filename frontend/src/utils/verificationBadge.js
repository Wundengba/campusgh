export function isVerificationBadgeEligible(
  hasApprovedApplication,
  studentStatus,
  isManuallyVerified = false,
) {
  return String(studentStatus || "").toLowerCase() !== "suspended"
    && (hasApprovedApplication === true || isManuallyVerified === true);
}

export async function fetchStudentVerificationFlags(supabase, userIds) {
  const ids = [...new Set((userIds || []).filter(
    (userId) => typeof userId === "string" && userId.trim(),
  ))];
  if (!ids.length) return new Map();
  if (!supabase) throw new Error("Student verification requires a Supabase connection.");

  const { data, error } = await supabase.rpc("get_student_verification_flags", {
    p_user_ids: ids,
  });
  if (error) {
    if (
      error.code === "PGRST202" ||
      /function .*get_student_verification_flags.*not found|schema cache/i.test(error.message || "")
    ) {
      throw new Error(`The verification lookup is unavailable. Apply migration 083. ${error.message}`);
    }
    throw error;
  }

  const flags = new Map((data || []).map((row) => [
    row.user_id,
    {
      isManuallyVerified: row.is_manually_verified === true,
      hasApprovedApplication: row.has_approved_application === true,
      isVerified: row.is_verified === true,
    },
  ]));
  const missingUserId = ids.find((userId) => !flags.has(userId));
  if (missingUserId) {
    throw new Error("The verification service did not return every requested user.");
  }
  return flags;
}
