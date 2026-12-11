import { useEffect, useState } from "react";
import {
  readQuickStartDismissal,
  saveQuickStartDismissal,
} from "../utils/studentQuickStart.js";
import "../styles/studentProductivity.css";

export default function StudentQuickStart({
  userId,
  visibility = {},
  onOpenProfile,
  onOpenCourses,
  onOpenAssignments,
  onOpenStudyTeams,
  onOpenChats,
}) {
  const [preference, setPreference] = useState(
    () => readQuickStartDismissal(userId),
  );
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState(preference.error);
  const dismissed = preference.dismissed;

  useEffect(() => {
    const nextPreference = readQuickStartDismissal(userId);
    setPreference(nextPreference);
    setActionError(nextPreference.error);
  }, [userId]);

  const actions = [
    visibility.profile !== false && {
      key: "profile",
      label: "Check your profile",
      description: "Make sure your student details are up to date.",
      onClick: onOpenProfile,
    },
    visibility.courses !== false && {
      key: "courses",
      label: "Find a course",
      description: "Continue a course and keep your learning progress together.",
      onClick: onOpenCourses,
    },
    visibility.assignments !== false && {
      key: "assignments",
      label: "Plan an assignment",
      description: "Add a due date and see it in My Week.",
      onClick: onOpenAssignments,
    },
    visibility["study-teams"] !== false && {
      key: "study-teams",
      label: "Join a study team",
      description: "Find people studying the same subject.",
      onClick: onOpenStudyTeams,
    },
    visibility.chats !== false && {
      key: "chats",
      label: "Open Chats",
      description: "Continue conversations with your teams and classmates.",
      onClick: onOpenChats,
    },
  ].filter(Boolean);

  const dismiss = async () => {
    setSaving(true);
    setActionError("");
    try {
      const saved = saveQuickStartDismissal(userId);
      if (!saved) {
        setActionError("Sign in to save this preference for your account.");
        return;
      }
      setPreference({ dismissed: true, error: "" });
    } catch (error) {
      setActionError(`Quick-start preference could not be saved: ${error.message || "Browser storage is unavailable."}`);
    } finally {
      setSaving(false);
    }
  };

  if (dismissed || !actions.length) return null;

  return (
    <section className="student-quick-start" aria-labelledby="student-quick-start-title">
      <div className="student-quick-start-heading">
        <div>
          <span>GET STARTED</span>
          <h2 id="student-quick-start-title">Make Campus Ghana work for you</h2>
          <p>Choose what helps. You can dismiss this guide any time.</p>
        </div>
        <button type="button" onClick={() => void dismiss()} disabled={saving}>
          {saving ? "Saving..." : "Dismiss"}
        </button>
      </div>
      {actionError && (
        <div className="alert alert-warning" role="alert">
          {actionError}
        </div>
      )}
      <div className="student-quick-start-actions">
        {actions.map((action) => (
          <button key={action.key} type="button" onClick={action.onClick}>
            <strong>{action.label}</strong>
            <span>{action.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
