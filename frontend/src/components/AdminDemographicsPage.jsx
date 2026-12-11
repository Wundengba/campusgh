import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import {
  buildDemographicsCsv,
  summarizeStudentDemographics,
} from "../utils/studentDemographics.js";
import "./AdminDemographicsPage.css";

const STUDENT_FIELDS = "id, class, gender, date_of_birth, enrolled, deleted_at";

const exportCsv = (summary) => {
  const blob = new Blob([`\uFEFF${buildDemographicsCsv(summary)}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `campus-ghana-demographics-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function Breakdown({ title, description, rows, total, emptyLabel }) {
  const max = Math.max(...rows.map((row) => row.count), 1);
  return (
    <section className="admin-demographics-card">
      <div className="admin-demographics-card-heading">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {rows.length ? (
        <div className="admin-demographics-breakdown">
          {rows.map((row) => (
            <div className="admin-demographics-breakdown-row" key={row.label}>
              <div className="admin-demographics-breakdown-label">
                <span title={row.label}>{row.label}</span>
                <strong>{row.count.toLocaleString()}</strong>
              </div>
              <div
                className="admin-demographics-bar-track"
                role="img"
                aria-label={`${row.label}: ${row.count} of ${total} students`}
              >
                <span style={{ width: `${(row.count / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="admin-demographics-empty">{emptyLabel}</p>
      )}
    </section>
  );
}

export default function AdminDemographicsPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    classLevel: "",
    gender: "",
    enrollment: "",
  });

  const loadStudents = useCallback(async () => {
    if (!supabase) {
      setStudents([]);
      setError("Demographic records are unavailable because Supabase is not configured.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    const pageSize = 1000;
    const allStudents = [];
    let page = 0;
    while (true) {
      const { data, error: loadError } = await supabase
        .from("students")
        .select(STUDENT_FIELDS)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(page * pageSize, ((page + 1) * pageSize) - 1);
      if (loadError) {
        setStudents([]);
        setError(`Student demographics could not be loaded: ${loadError.message}`);
        setLoading(false);
        return;
      }
      allStudents.push(...(data || []));
      if ((data || []).length < pageSize) break;
      page += 1;
    }

    if (allStudents.length) {
      setStudents(allStudents);
    } else {
      setStudents([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const summary = useMemo(
    () => summarizeStudentDemographics(students, filters),
    [filters, students],
  );
  const options = useMemo(() => ({
    classes: [...new Set(students.map((student) => String(student.class || "").trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right)),
  }), [students]);
  const clearFilters = () => setFilters({
    classLevel: "",
    gender: "",
    enrollment: "",
  });

  return (
    <div className="fade-in admin-demographics-page">
      <header className="admin-demographics-header">
        <div>
          <span className="admin-demographics-eyebrow">STUDENT INSIGHTS</span>
          <h1 className="page-title">Demographics</h1>
          <p className="page-sub">
            Explore privacy-conscious summaries of enrolled students by class, age, and gender.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => exportCsv(summary)}
          disabled={loading || !summary.total}
        >
          Export aggregate CSV
        </button>
      </header>

      {error && (
        <div className="alert alert-warning" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-outline" onClick={() => void loadStudents()} disabled={loading}>
            {loading ? "Refreshing..." : "Try again"}
          </button>
        </div>
      )}

      <section className="admin-demographics-filters" aria-label="Demographic filters">
        <label>
          Class
          <select
            className="form-control"
            value={filters.classLevel}
            onChange={(event) => setFilters((current) => ({ ...current, classLevel: event.target.value }))}
          >
            <option value="">All classes</option>
            {options.classes.map((classLevel) => <option key={classLevel} value={classLevel}>{classLevel}</option>)}
          </select>
        </label>
        <label>
          Gender
          <select
            className="form-control"
            value={filters.gender}
            onChange={(event) => setFilters((current) => ({ ...current, gender: event.target.value }))}
          >
            <option value="">All categories</option>
            <option value="Female">Female</option>
            <option value="Male">Male</option>
            <option value="Other / self-described">Other / self-described</option>
            <option value="Not recorded">Not recorded</option>
          </select>
        </label>
        <label>
          Enrollment
          <select
            className="form-control"
            value={filters.enrollment}
            onChange={(event) => setFilters((current) => ({ ...current, enrollment: event.target.value }))}
          >
            <option value="">All enrollment states</option>
            <option value="Enrolled">Enrolled</option>
            <option value="Not enrolled">Not enrolled</option>
          </select>
        </label>
        <button type="button" className="admin-demographics-clear" onClick={clearFilters}>
          Clear filters
        </button>
      </section>

      {loading ? (
        <div className="admin-demographics-loading" role="status">Loading student demographics...</div>
      ) : (
        <>
          <section className="admin-demographics-overview" aria-label="Demographic overview">
            <article>
              <span>STUDENTS IN VIEW</span>
              <strong>{summary.total.toLocaleString()}</strong>
              <small>After applying filters</small>
            </article>
            <article>
              <span>ENROLLED</span>
              <strong>{summary.enrolled.toLocaleString()}</strong>
              <small>{summary.total ? `${Math.round((summary.enrolled / summary.total) * 100)}% of current view` : "No records in this view"}</small>
            </article>
            <article>
              <span>PROFILE COMPLETENESS</span>
              <strong>{summary.coverage.length
                ? `${Math.round(summary.coverage.reduce((sum, item) => sum + item.percent, 0) / summary.coverage.length)}%`
                : "0%"}</strong>
              <small>Average across core fields</small>
            </article>
          </section>

          {!summary.total ? (
            <div className="admin-demographics-empty admin-demographics-no-results">
              <strong>No students match these filters.</strong>
              <span>Clear one or more filters to view the available cohort.</span>
            </div>
          ) : (
            <div className="admin-demographics-grid">
              <Breakdown
                title="By class"
                description="Current student class distribution."
                rows={summary.classCounts}
                total={summary.total}
                emptyLabel="No class data is available."
              />
              <Breakdown
                title="By gender"
                description="Self-reported profile categories."
                rows={summary.genderCounts}
                total={summary.total}
                emptyLabel="No gender data is available."
              />
              <Breakdown
                title="By age band"
                description="Age is calculated from date of birth; exact birth dates are never shown."
                rows={summary.ageBandCounts}
                total={summary.total}
                emptyLabel="No valid birth dates are available."
              />
              <section className="admin-demographics-card admin-demographics-coverage">
                <div className="admin-demographics-card-heading">
                  <h2>Data coverage</h2>
                  <p>Completeness of key profile fields in the current view.</p>
                </div>
                {summary.coverage.map((item) => (
                  <div className="admin-demographics-coverage-row" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{item.percent}%</strong>
                    <div className="admin-demographics-bar-track" role="img" aria-label={`${item.label}: ${item.percent}% recorded`}>
                      <span style={{ width: `${item.percent}%` }} />
                    </div>
                  </div>
                ))}
                <p className="admin-demographics-privacy-note">
                  Only aggregate counts are displayed or exported. Names, student IDs, and exact birth dates are excluded.
                </p>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
