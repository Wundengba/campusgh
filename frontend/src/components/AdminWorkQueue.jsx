import "../styles/studentProductivity.css";

export default function AdminWorkQueue({
  pendingSelections = 0,
  outstandingFeeRecords = 0,
  unreadSupport = 0,
  onNavigate,
  loading = false,
}) {
  const items = [
    {
      key: "pending",
      title: "Selections to review",
      count: pendingSelections,
      description: "Review student school choices.",
      tab: "pending",
    },
    {
      key: "fees",
      title: "Outstanding fee records",
      count: outstandingFeeRecords,
      description: "Follow up on unpaid balances.",
      tab: "fees",
    },
    {
      key: "helpdesk",
      title: "Unread support requests",
      count: unreadSupport,
      description: "Respond to students who need help.",
      tab: "helpdesk",
    },
  ];
  const actionableCount = items.reduce((total, item) => total + item.count, 0);

  return (
    <section className="admin-work-queue" aria-labelledby="admin-work-queue-title">
      <div className="student-productivity-section-heading">
        <div>
          <span>OPERATIONS</span>
          <h2 id="admin-work-queue-title">Work queue</h2>
          <p>{loading ? "Updating your actionable items..." : `${actionableCount} item${actionableCount === 1 ? "" : "s"} need attention`}</p>
        </div>
      </div>
      {loading ? (
        <div className="student-productivity-empty" role="status">Loading actionable work...</div>
      ) : actionableCount ? (
        <div className="admin-work-queue-grid">
          {items.filter((item) => item.count > 0).map((item) => (
            <button
              type="button"
              className="admin-work-queue-item"
              key={item.key}
              onClick={() => onNavigate?.(item.tab)}
            >
              <strong>{item.count.toLocaleString()}</strong>
              <span>{item.title}</span>
              <small>{item.description}</small>
              <span className="student-more-open">Review <span aria-hidden="true">→</span></span>
            </button>
          ))}
        </div>
      ) : (
        <div className="student-productivity-empty" role="status">
          No urgent selections, fee balances, or unread support requests right now.
        </div>
      )}
    </section>
  );
}
