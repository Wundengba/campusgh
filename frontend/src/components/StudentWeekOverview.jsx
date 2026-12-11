import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import { useStudentPortalRecords } from "../hooks/useStudentPortalRecords.js";
import { buildStudentWeekItems, getStudentWeekWindow } from "../utils/studentWeek.js";
import {
  buildStudentCalendar,
  buildStudentWeekExport,
  downloadTextFile,
} from "../utils/studentCalendar.js";
import "../styles/studentProductivity.css";

const formatDate = (value) => new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
}).format(value);

export default function StudentWeekOverview({
  studentData,
  feesData = [],
  recentUpdates = [],
  unreadNotificationCount = 0,
  onOpenAssignments,
  onOpenLiveTests,
  onOpenStudyTeams,
  onOpenFees,
  onOpenSocial,
  onOpenNotifications,
  onOpenChats,
}) {
  const {
    records: assignmentRecords,
    loading: assignmentsLoading,
    error: assignmentsError,
    reload: reloadAssignments,
  } = useStudentPortalRecords("assignment_status");
  const [scheduledItems, setScheduledItems] = useState({
    tests: [],
    teamTasks: [],
    teamSessions: [],
    campusEvents: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadSchedule = useCallback(async () => {
    if (!supabase) {
      setLoadError("Your live schedule is unavailable in preview mode.");
      setScheduledItems({ tests: [], teamTasks: [], teamSessions: [], campusEvents: [] });
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError("");
    const { start, end } = getStudentWeekWindow();
    try {
      const [testsResult, tasksResult, sessionsResult, eventsResult] = await Promise.all([
        supabase
          .from("live_tests")
          .select("id, title, subject, start_time")
          .eq("is_active", true)
          .gte("start_time", start.toISOString())
          .lt("start_time", end.toISOString())
          .order("start_time", { ascending: true }),
        supabase
          .from("collaborative_study_team_tasks")
          .select("id, title, due_at, status")
          .eq("status", "open")
          .not("due_at", "is", null)
          .gte("due_at", new Date(start.getTime() - 7 * 86400000).toISOString())
          .lt("due_at", end.toISOString())
          .order("due_at", { ascending: true }),
        supabase
          .from("collaborative_study_team_sessions")
          .select("id, title, starts_at")
          .gte("starts_at", start.toISOString())
          .lt("starts_at", end.toISOString())
          .order("starts_at", { ascending: true }),
        supabase
          .from("campus_social_events")
          .select("id, title, location, starts_at")
          .gte("starts_at", start.toISOString())
          .lt("starts_at", end.toISOString())
          .order("starts_at", { ascending: true })
          .limit(20),
      ]);
      const sourceErrors = [
        testsResult.error && `Live tests: ${testsResult.error.message}`,
        tasksResult.error && `Study-team tasks: ${tasksResult.error.message}`,
        sessionsResult.error && `Study-team sessions: ${sessionsResult.error.message}`,
        eventsResult.error && `Campus events: ${eventsResult.error.message}`,
      ].filter(Boolean);

      setScheduledItems({
        tests: testsResult.data || [],
        teamTasks: tasksResult.data || [],
        teamSessions: sessionsResult.data || [],
        campusEvents: eventsResult.data || [],
      });
      setLoadError(sourceErrors.length ? `Some schedule items could not be loaded. ${sourceErrors.join(" ")}` : "");
    } catch (error) {
      setScheduledItems({ tests: [], teamTasks: [], teamSessions: [], campusEvents: [] });
      setLoadError(`Your schedule could not be loaded: ${error.message || "Supabase request failed."}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const agendaItems = useMemo(
    () => buildStudentWeekItems({
      assignments: assignmentRecords,
      tests: scheduledItems.tests,
      teamTasks: scheduledItems.teamTasks,
      teamSessions: scheduledItems.teamSessions,
      campusEvents: scheduledItems.campusEvents,
      fees: feesData,
    }),
    [assignmentRecords, feesData, scheduledItems],
  );
  const weekRange = useMemo(() => {
    const { start, end } = getStudentWeekWindow();
    const lastDay = new Date(end);
    lastDay.setDate(lastDay.getDate() - 1);
    return `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${lastDay.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  }, []);
  const latestUpdates = useMemo(
    () => [...recentUpdates]
      .sort((left, right) => new Date(right.created_at || 0) - new Date(left.created_at || 0))
      .slice(0, 2),
    [recentUpdates],
  );
  const openTab = (tab) => {
    if (tab === "assignments") onOpenAssignments?.();
    else if (tab === "live-tests") onOpenLiveTests?.();
    else if (tab === "study-teams") onOpenStudyTeams?.();
    else if (tab === "pay-fees") onOpenFees?.();
    else if (tab === "social") onOpenSocial?.();
  };
  const exportCalendar = () => {
    const calendar = buildStudentCalendar(agendaItems.filter((item) => !item.overdue));
    downloadTextFile("campus-ghana-my-week.ics", calendar, "text/calendar;charset=utf-8");
  };
  const exportWeek = () => {
    const data = buildStudentWeekExport({
      studentData,
      assignments: assignmentRecords,
      scheduledItems,
      fees: feesData,
    });
    downloadTextFile(
      "campus-ghana-my-week.json",
      JSON.stringify(data, null, 2),
      "application/json;charset=utf-8",
    );
  };

  return (
    <section className="student-week" aria-labelledby="student-week-title">
      <div className="student-productivity-section-heading">
        <div>
          <span>PLAN AHEAD</span>
          <h2 id="student-week-title">My Week</h2>
          <p>{weekRange} · Upcoming learning and school commitments</p>
        </div>
        <div className="student-week-actions">
          <button type="button" className="student-productivity-text-button" onClick={exportCalendar}>
            Add to calendar
          </button>
          <button type="button" className="student-productivity-text-button" onClick={exportWeek}>
            Export My Week
          </button>
          <button type="button" className="student-productivity-text-button" onClick={onOpenNotifications}>
            {unreadNotificationCount ? `${unreadNotificationCount} unread updates` : "Campus updates"}
          </button>
          <button type="button" className="student-productivity-retry" onClick={() => {
            void loadSchedule();
            void reloadAssignments();
          }} disabled={loading || assignmentsLoading}>
            Refresh
          </button>
        </div>
      </div>
      <p className="student-week-note">
        Calendar reminders are managed by your calendar app. Campus Ghana does not send background push reminders.
      </p>

      {(loadError || assignmentsError) && (
        <div className="alert alert-warning student-week-error" role="alert">
          {loadError || assignmentsError}
          <button type="button" className="student-productivity-retry" onClick={() => {
            void loadSchedule();
            void reloadAssignments();
          }}>
            Try again
          </button>
        </div>
      )}

      {loading || assignmentsLoading ? (
        <div className="student-productivity-empty" role="status">Loading your week...</div>
      ) : agendaItems.length ? (
        <div className="student-week-list">
          {agendaItems.slice(0, 8).map((item) => (
            <article className={`student-week-item${item.overdue ? " is-overdue" : ""}`} key={item.id}>
              <div className="student-week-item-date">
                <strong>{item.date.toLocaleDateString(undefined, { weekday: "short" })}</strong>
                <span>{item.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              </div>
              <div className="student-week-item-copy">
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
                <time dateTime={item.date.toISOString()}>{formatDate(item.date)}</time>
              </div>
              <div className="student-week-item-actions">
                {item.overdue && <span className="student-week-overdue-label">Needs attention</span>}
                <button type="button" onClick={() => openTab(item.tab)}>Open</button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="student-productivity-empty">
          <strong>{loadError || assignmentsError ? "Some schedule items are unavailable." : "Your week is clear."}</strong>
          <span>{loadError || assignmentsError
            ? "Try again when your connection is available. You can still add a personal assignment below."
            : "Add a personal assignment or join a study team to keep your plan up to date."}</span>
          <div className="student-week-empty-actions">
            <button type="button" className="btn btn-outline" onClick={onOpenAssignments}>Add assignment</button>
            <button type="button" className="btn btn-outline" onClick={onOpenStudyTeams}>Open study teams</button>
            <button type="button" className="btn btn-outline" onClick={onOpenChats}>Open chats</button>
          </div>
        </div>
      )}

      {latestUpdates.length > 0 && (
        <div className="student-week-updates">
          <div className="student-week-updates-heading">
            <strong>Recent updates</strong>
            <button type="button" className="student-productivity-text-button" onClick={onOpenNotifications}>View all</button>
          </div>
          {latestUpdates.map((update) => (
            <button
              type="button"
              className="student-week-update"
              key={update.id}
              onClick={onOpenNotifications}
            >
              <span>{update.title || "Campus update"}</span>
              <small>{update.message || "Open notifications for more details."}</small>
            </button>
          ))}
        </div>
      )}

      {!studentData?.id && !assignmentsError && (
        <p className="student-week-note">
          Sign in to a linked student account to save personal assignments and load your private study schedule.
        </p>
      )}
    </section>
  );
}
