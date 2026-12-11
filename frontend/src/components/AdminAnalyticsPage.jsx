import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import "./AdminAnalyticsPage.css";

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-GH", { maximumFractionDigits: 1 });

const formatMoney = (value) =>
  new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency: "GHS",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const readChartRows = (value) => Array.isArray(value) ? value : [];

const getAnalyticsError = (error) => {
  if (error?.code === "PGRST202" || /get_admin_analytics_summary/i.test(error?.message || "")) {
    return "Analytics are not set up yet. Apply backend/supabase/migrations/100_admin_user_directory_analytics.sql and refresh.";
  }
  return error?.message || "The analytics summary could not be loaded.";
};

const buildCsv = (summary) => {
  const rows = [["Area", "Metric", "Value"]];
  const addValues = (area, values) => {
    Object.entries(values || {}).forEach(([key, value]) => {
      if (value == null || typeof value === "object") return;
      rows.push([area, key.replace(/_/g, " "), String(value)]);
    });
  };
  addValues("Accounts", summary.accounts);
  addValues("Students", summary.students);
  addValues("Schools", summary.schools);
  addValues("Admissions", summary.admissions);
  addValues("Academics", summary.academics);
  addValues("Engagement", summary.engagement);
  addValues("Finance", summary.finance);
  addValues("Support", summary.support);
  return rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
};

function MetricCard({ label, value, note }) {
  return (
    <article className="admin-analytics-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

function Distribution({ title, rows }) {
  const items = readChartRows(rows);
  const maximum = Math.max(1, ...items.map((item) => Number(item.value || 0)));
  return (
    <section className="admin-analytics-chart">
      <h3>{title}</h3>
      {items.length ? (
        <div className="admin-analytics-bars">
          {items.map((item) => (
            <div className="admin-analytics-bar-row" key={item.label}>
              <span title={item.label}>{item.label}</span>
              <div aria-hidden="true">
                <i style={{ width: `${Math.min(100, (Number(item.value || 0) / maximum) * 100)}%` }} />
              </div>
              <strong>{formatNumber(item.value)}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p className="admin-analytics-empty">No records available.</p>
      )}
    </section>
  );
}

function AnalyticsSection({ title, description, metrics, children }) {
  return (
    <section className="admin-analytics-section">
      <header>
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
      </header>
      {metrics?.length > 0 && (
        <div className="admin-analytics-metrics">
          {metrics.map((metric) => <MetricCard key={metric.label} {...metric} />)}
        </div>
      )}
      {children && <div className="admin-analytics-charts">{children}</div>}
    </section>
  );
}

export default function AdminAnalyticsPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (!supabase) {
        throw new Error("Analytics require a Supabase connection.");
      }
      const { data, error: loadError } = await supabase.rpc("get_admin_analytics_summary");
      if (loadError) throw loadError;
      if (!data || typeof data !== "object") {
        throw new Error("The analytics service returned an invalid summary.");
      }
      setSummary(data);
    } catch (loadError) {
      setError(getAnalyticsError(loadError));
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const downloadCsv = () => {
    if (!summary) return;
    const blob = new Blob([buildCsv(summary)], { type: "text/csv;charset=utf-8" });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `campusghana-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(downloadUrl);
  };

  const accounts = summary?.accounts || {};
  const students = summary?.students || {};
  const schools = summary?.schools || {};
  const admissions = summary?.admissions || {};
  const academics = summary?.academics || {};
  const engagement = summary?.engagement || {};
  const finance = summary?.finance || {};
  const support = summary?.support || {};
  const monthlySignups = readChartRows(accounts.registrations_by_month);
  const maxMonthlySignups = Math.max(1, ...monthlySignups.map((item) => Number(item.value || 0)));

  return (
    <main className="admin-analytics-page fade-in">
      <header className="admin-analytics-header">
        <div>
          <p className="admin-analytics-eyebrow">PLATFORM OVERVIEW</p>
          <h1>Analytics</h1>
          <p>Comprehensive account, academic, engagement, support, and finance activity.</p>
        </div>
        <div className="admin-analytics-actions">
          {summary?.generated_at && (
            <span>Updated {new Intl.DateTimeFormat("en-GH", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(summary.generated_at))}</span>
          )}
          <button type="button" onClick={() => void loadAnalytics()} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" onClick={downloadCsv} disabled={!summary}>
            Export CSV
          </button>
        </div>
      </header>

      {error && <p className="admin-analytics-error" role="alert">{error}</p>}
      {loading && !summary ? (
        <p className="admin-analytics-loading" role="status">Loading platform analytics…</p>
      ) : summary ? (
        <>
          <AnalyticsSection
            title="Accounts"
            description="Registered profiles, role distribution, verification, and the last 12 months of signups."
            metrics={[
              { label: "Registered users", value: formatNumber(accounts.total) },
              { label: "Manually verified", value: formatNumber(accounts.manually_verified) },
              { label: "New in 30 days", value: formatNumber(accounts.new_last_30_days) },
            ]}
          >
            <Distribution title="Users by role" rows={accounts.by_role} />
            <section className="admin-analytics-chart admin-analytics-monthly">
              <h3>Monthly signups</h3>
              <div className="admin-analytics-month-bars">
                {monthlySignups.map((item) => (
                  <div className="admin-analytics-month" key={item.label} title={`${item.label}: ${formatNumber(item.value)}`}>
                    <strong>{formatNumber(item.value)}</strong>
                    <i style={{ height: `${Math.max(3, (Number(item.value || 0) / maxMonthlySignups) * 100)}%` }} />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </section>
          </AnalyticsSection>

          <AnalyticsSection
            title="Students and admissions"
            description="Student account lifecycle, placement selections, class distribution, and school choices."
            metrics={[
              { label: "Student records", value: formatNumber(students.total) },
              { label: "Active", value: formatNumber(students.active) },
              { label: "Pending setup", value: formatNumber(students.pending) },
              { label: "Suspended", value: formatNumber(students.suspended) },
              { label: "Selections", value: formatNumber(admissions.selections_total) },
              { label: "Confirmed placements", value: formatNumber(admissions.confirmed) },
            ]}
          >
            <Distribution title="Students by status" rows={students.by_status} />
            <Distribution title="Students by class" rows={students.by_class} />
            <Distribution title="School selections by status" rows={admissions.by_status} />
            <Distribution title="Most selected schools" rows={admissions.top_schools} />
          </AnalyticsSection>

          <AnalyticsSection
            title="Schools"
            description="Registered school coverage by activity, category, and region."
            metrics={[
              { label: "Registered schools", value: formatNumber(schools.total) },
              { label: "Active schools", value: formatNumber(schools.active) },
              { label: "Regions represented", value: formatNumber(schools.regions_count) },
            ]}
          >
            <Distribution title="Schools by category" rows={schools.by_category} />
            <Distribution title="Schools by region" rows={schools.by_region} />
          </AnalyticsSection>

          <AnalyticsSection
            title="Academics"
            description="Scores, results, published courses, enrolments, and lesson completion."
            metrics={[
              { label: "Score records", value: formatNumber(academics.score_count) },
              { label: "Average score", value: `${formatNumber(academics.average_score)}%` },
              { label: "Result records", value: formatNumber(academics.result_count) },
              { label: "Average aggregate", value: formatNumber(academics.average_aggregate) },
              { label: "Published courses", value: formatNumber(academics.published_courses) },
              { label: "Course enrolments", value: formatNumber(academics.course_enrolments) },
              { label: "Lessons completed", value: formatNumber(academics.lessons_completed) },
            ]}
          />

          <AnalyticsSection
            title="Engagement and communications"
            description="Attendance, direct messages, campus social interactions, and events."
            metrics={[
              { label: "Attendance records", value: formatNumber(engagement.attendance_total) },
              { label: "Present", value: formatNumber(engagement.attendance_present) },
              { label: "Absent", value: formatNumber(engagement.attendance_absent) },
              { label: "Late", value: formatNumber(engagement.attendance_late) },
              { label: "Chat messages", value: formatNumber(engagement.chat_messages) },
              { label: "Social posts", value: formatNumber(engagement.social_posts) },
              { label: "Comments and reactions", value: formatNumber(engagement.social_comments + engagement.social_reactions) },
              { label: "Upcoming events", value: formatNumber(engagement.upcoming_events) },
            ]}
          />

          <AnalyticsSection
            title="Finance and support"
            description="Fee collection, verification applications, and support ticket volume."
            metrics={[
              { label: "Fee records", value: formatNumber(finance.fee_records) },
              { label: "Billed", value: formatMoney(finance.billed) },
              { label: "Collected", value: formatMoney(finance.collected) },
              { label: "Outstanding", value: formatMoney(finance.outstanding) },
              { label: "Verification applications", value: formatNumber(finance.verification_applications) },
              { label: "Support tickets", value: formatNumber(support.tickets_total) },
            ]}
          >
            <Distribution title="Verification applications" rows={finance.verification_by_status} />
            <Distribution title="Support ticket status" rows={support.tickets_by_status} />
          </AnalyticsSection>
        </>
      ) : (
        <p className="admin-analytics-loading">Analytics are unavailable until the issue above is resolved.</p>
      )}
    </main>
  );
}
