import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import { useStudentPortalRecords } from "../hooks/useStudentPortalRecords.js";
import {
  gradeDailyPractice,
  selectDailyPracticeQuestions,
} from "../utils/dailyPractice.js";
import "../styles/studentProductivity.css";

const localDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const assignmentPayload = (assignment) => {
  const { id, record_key, created_at, updated_at, ...payload } = assignment;
  return payload;
};

export default function StudentAssignmentsPage({ studentData, onOpenMaterials }) {
  const {
    records,
    loading,
    error,
    saveRecord,
    deleteRecord,
    reload,
  } = useStudentPortalRecords("assignment_status");
  const {
    records: dailyRecords,
    loading: dailyRecordsLoading,
    error: dailyRecordsError,
    saveRecord: saveDailyRecord,
  } = useStudentPortalRecords("daily_practice");
  const [form, setForm] = useState({ title: "", subject: "", due: "" });
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [today, setToday] = useState(() => localDateKey());
  const [dailyQuestions, setDailyQuestions] = useState([]);
  const [dailyAnswers, setDailyAnswers] = useState({});
  const [dailyLoading, setDailyLoading] = useState(true);
  const [dailySaving, setDailySaving] = useState(false);
  const [dailyError, setDailyError] = useState("");
  const [dailySubmitted, setDailySubmitted] = useState(null);
  const [dailyReloadKey, setDailyReloadKey] = useState(0);

  const assignments = useMemo(
    () => records
      .filter((record) => record.title && record.due)
      .sort((left, right) => String(left.due).localeCompare(String(right.due))),
    [records],
  );
  const todayAssignment = useMemo(
    () => dailyRecords.find((record) => record.assignment_date === today) || null,
    [dailyRecords, today],
  );
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentDate = localDateKey();
      setToday((previous) => previous === currentDate ? previous : currentDate);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (dailyRecordsLoading) return undefined;
    let active = true;
    const prepareDailyPractice = async () => {
      setDailyError("");
      setDailyLoading(true);
      setDailyQuestions([]);
      setDailyAnswers({});
      setDailySubmitted(null);
      if (todayAssignment) {
        setDailyQuestions(todayAssignment.questions || []);
        setDailyAnswers(todayAssignment.answers || {});
        setDailySubmitted(todayAssignment.status === "submitted" ? todayAssignment : null);
        setDailyLoading(false);
        return;
      }
      if (!studentData?.id) {
        setDailyQuestions([]);
        setDailyLoading(false);
        setDailyError("A linked student profile is required to prepare your daily practice.");
        return;
      }
      if (!supabase) {
        setDailyQuestions([]);
        setDailyLoading(false);
        setDailyError("Daily practice is unavailable because Supabase is not configured.");
        return;
      }

      try {
        let contentQuery = supabase
          .from("study_content")
          .select("id, title, subject")
          .eq("is_published", true);
        const { data: materials, error: materialError } = await contentQuery;
        if (materialError) throw materialError;
        const materialRows = materials || [];
        if (!materialRows.length) {
          setDailyQuestions([]);
          return;
        }

        const { data: progress, error: progressError } = await supabase
          .from("student_study_progress")
          .select("content_id")
          .eq("student_id", studentData.id);
        if (progressError) throw progressError;
        const studiedMaterialIds = new Set((progress || []).map((item) => item.content_id));
        const studiedMaterials = studiedMaterialIds.size
          ? materialRows.filter((item) => studiedMaterialIds.has(item.id))
          : materialRows;
        const contentById = new Map(materialRows.map((item) => [item.id, item]));
        const { data: questions, error: questionsError } = await supabase
          .from("study_questions")
          .select("id, content_id, question_text, question_type, correct_answer, points, chapter_index, study_answers(id, answer_text, is_correct, order_index)")
          .in("content_id", studiedMaterials.map((item) => item.id))
          .in("question_type", ["multiple_choice", "true_false"]);
        if (questionsError) throw questionsError;
        const candidateQuestions = (questions || []).map((question) => ({
          ...question,
          study_content: contentById.get(question.content_id),
        }));
        const selected = selectDailyPracticeQuestions(
          candidateQuestions,
          today,
          studentData.id,
          5,
        );
        if (active) setDailyQuestions(selected);
      } catch (error) {
        if (active) {
          console.error("Could not prepare daily study practice:", error);
          setDailyQuestions([]);
          setDailyError(`Daily practice could not be prepared: ${error.message || "Study materials are unavailable."}`);
        }
      } finally {
        if (active) setDailyLoading(false);
      }
    };

    void prepareDailyPractice();
    return () => {
      active = false;
    };
  }, [
    dailyRecordsLoading,
    dailyReloadKey,
    studentData?.id,
    today,
    todayAssignment,
  ]);

  const addAssignment = async (event) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title || !form.due) {
      setActionError("Add a task name and due date.");
      return;
    }
    const recordKey = globalThis.crypto?.randomUUID?.();
    if (!recordKey) {
      setActionError("This browser cannot create a secure assignment ID. Update your browser and try again.");
      return;
    }

    setSaving(true);
    setActionError("");
    const saved = await saveRecord({
      assignment_id: recordKey,
      title,
      subject: form.subject.trim(),
      due: form.due,
      status: "pending",
    }, recordKey);
    setSaving(false);
    if (saved) setForm({ title: "", subject: "", due: "" });
  };

  const updateStatus = async (assignment, status) => {
    const key = assignment.record_key || assignment.id;
    setActionError("");
    const saved = await saveRecord(
      { ...assignmentPayload(assignment), status },
      key,
    );
    if (!saved) setActionError("The assignment status was not saved. Check your connection and try again.");
  };

  const removeAssignment = async (assignment) => {
    const key = assignment.record_key || assignment.id;
    setActionError("");
    const removed = await deleteRecord(key);
    if (!removed) setActionError("The assignment could not be removed. Check your connection and try again.");
  };

  const submitDailyPractice = async (event) => {
    event.preventDefault();
    if (!dailyQuestions.length || dailySaving || !studentData?.id) return;
    const unanswered = dailyQuestions.filter((question) => !dailyAnswers[question.id]);
    if (unanswered.length) {
      setDailyError(`Answer all ${dailyQuestions.length} questions before submitting.`);
      return;
    }

    setDailySaving(true);
    setDailyError("");
    const result = gradeDailyPractice(dailyQuestions, dailyAnswers);
    const saved = await saveDailyRecord({
      assignment_date: today,
      title: "Daily study practice",
      subject: [...new Set(dailyQuestions.map((question) => question.subject).filter(Boolean))].join(", "),
      due: today,
      status: "submitted",
      questions: dailyQuestions,
      answers: dailyAnswers,
      ...result,
      completed_at: new Date().toISOString(),
    }, `daily-practice-${today}`);
    if (saved) {
      setDailySubmitted(saved);
    } else {
      setDailyError("Your answers could not be saved. Check your connection and submit again.");
    }
    setDailySaving(false);
  };

  return (
    <div className="fade-in student-assignments-page">
      <header className="page-header">
        <div className="page-title">Assignments</div>
        <div className="page-sub">
          Keep your tasks and due dates together. These personal reminders are visible only to you.
        </div>
      </header>

      {(error || actionError) && (
        <div className="alert alert-warning" role="alert">
          <span>{actionError || error}</span>
          {error && (
            <button type="button" className="student-productivity-retry" onClick={() => void reload()}>
              Try again
            </button>
          )}
        </div>
      )}

      {dailyRecordsError && <div className="alert alert-warning" role="alert">{dailyRecordsError}</div>}
      {dailyError && (
        <div className="alert alert-warning" role="alert">
          <span>{dailyError}</span>
          <button
            type="button"
            className="student-productivity-retry"
            onClick={() => setDailyReloadKey((key) => key + 1)}
            disabled={dailyLoading || dailySaving}
          >
            Try again
          </button>
        </div>
      )}

      <section className="student-daily-practice" aria-labelledby="student-daily-practice-title">
        <div className="student-daily-practice-heading">
          <div>
            <span>DAILY PRACTICE · {today}</span>
            <h2 id="student-daily-practice-title">A short quiz from your study library</h2>
            <p>
              Questions are selected from published materials for your learning level and, when available, materials you have studied.
            </p>
          </div>
          {dailySubmitted && (
            <strong className="student-daily-practice-score">
              {dailySubmitted.earnedPoints}/{dailySubmitted.totalPoints} · {dailySubmitted.percentage}%
            </strong>
          )}
        </div>
        {dailyLoading || dailyRecordsLoading ? (
          <div className="student-productivity-empty" role="status">Preparing today’s questions from your study materials...</div>
        ) : dailyQuestions.length ? (
          <form onSubmit={submitDailyPractice}>
            <div className="student-daily-question-list">
              {dailyQuestions.map((question, index) => {
                const submitted = Boolean(dailySubmitted);
                const correct = submitted
                  && String(dailySubmitted.answers?.[question.id] || "").toLowerCase()
                    === String(question.correct_answer).toLowerCase();
                const options = question.question_type === "true_false"
                  ? [{ id: "true", answer_text: "True" }, { id: "false", answer_text: "False" }]
                  : question.options;
                return (
                  <fieldset className="student-daily-question" key={question.id} disabled={submitted || dailySaving}>
                    <legend>
                      <span>{index + 1}</span>
                      <span>{question.question_text}</span>
                    </legend>
                    <small>{question.subject || "Study library"} · {question.content_title}</small>
                    <div className="student-daily-options">
                      {options.map((option) => (
                        <label
                          className={`student-daily-option${dailyAnswers[question.id] === option.id ? " is-selected" : ""}${submitted && option.id === question.correct_answer ? " is-correct" : ""}`}
                          key={option.id}
                        >
                          <input
                            type="radio"
                            name={`daily-question-${question.id}`}
                            value={option.id}
                            checked={dailyAnswers[question.id] === option.id}
                            onChange={() => setDailyAnswers((current) => ({ ...current, [question.id]: option.id }))}
                          />
                          <span>{option.answer_text}</span>
                        </label>
                      ))}
                    </div>
                    {submitted && (
                      <span className={`student-daily-feedback${correct ? " is-correct" : " is-incorrect"}`}>
                        {correct ? "Correct" : "Review this answer"}
                      </span>
                    )}
                  </fieldset>
                );
              })}
            </div>
            {dailySubmitted ? (
              <p className="student-daily-complete" role="status">Submitted. Your next randomized practice set will be ready tomorrow.</p>
            ) : (
              <button type="submit" className="btn btn-blue" disabled={dailySaving}>
                {dailySaving ? "Saving your answers..." : "Submit daily practice"}
              </button>
            )}
          </form>
        ) : (
          <div className="student-productivity-empty">
            <strong>No quiz questions are ready for today.</strong>
            <span>
              {dailyError
                ? "Fix the issue above and try again."
                : "Your study library needs published multiple-choice or true/false questions for your learning level."}
            </span>
            <button type="button" className="student-productivity-retry" onClick={onOpenMaterials}>
              Open study library
            </button>
          </div>
        )}
      </section>

      <form className="card card-padded student-assignment-form" onSubmit={addAssignment}>
        <h2>Add a personal assignment</h2>
        <div className="student-assignment-fields">
          <label>
            Task
            <input
              className="form-control"
              maxLength={120}
              required
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              placeholder="e.g. Mathematics revision"
            />
          </label>
          <label>
            Subject
            <input
              className="form-control"
              maxLength={80}
              value={form.subject}
              onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))}
              placeholder="Optional"
            />
          </label>
          <label>
            Due date
            <input
              className="form-control"
              type="date"
              required
              value={form.due}
              onChange={(event) => setForm((current) => ({ ...current, due: event.target.value }))}
            />
          </label>
          <button className="btn btn-blue" type="submit" disabled={saving || loading}>
            {saving ? "Saving..." : "Add assignment"}
          </button>
        </div>
      </form>

      <section className="student-assignment-list" aria-labelledby="student-assignment-list-title">
        <div className="student-productivity-section-heading">
          <div>
            <span>YOUR TASKS</span>
            <h2 id="student-assignment-list-title">Assignment tracker</h2>
          </div>
          <button type="button" className="student-productivity-retry" onClick={() => void reload()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        {loading ? (
          <div className="student-productivity-empty" role="status">Loading your saved assignments...</div>
        ) : assignments.length ? (
          <div className="student-assignment-items">
            {assignments.map((assignment) => {
              const submitted = assignment.status === "submitted";
              return (
                <article className={`student-assignment-item${submitted ? " is-complete" : ""}`} key={assignment.record_key || assignment.id}>
                  <div className="student-assignment-copy">
                    <strong>{assignment.title}</strong>
                    <span>{assignment.subject || "Personal task"} · Due {assignment.due}</span>
                    <span className={`student-assignment-status${submitted ? " is-complete" : ""}`}>
                      {submitted ? "Submitted" : "In progress"}
                    </span>
                  </div>
                  <div className="student-assignment-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => void updateStatus(assignment, submitted ? "pending" : "submitted")}
                    >
                      {submitted ? "Reopen" : "Mark submitted"}
                    </button>
                    <button
                      type="button"
                      className="student-productivity-text-button"
                      onClick={() => void removeAssignment(assignment)}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="student-productivity-empty">
            {error
              ? "Your assignments could not be loaded. Retry when your connection is available."
              : "No personal assignments yet. Add a task above to see it in My Week."}
          </div>
        )}
      </section>
    </div>
  );
}
