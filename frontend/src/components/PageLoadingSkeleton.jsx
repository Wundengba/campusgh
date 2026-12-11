export function PageLoadingSkeleton({ title = "page" }) {
  return <span className="page-loading-status" role="status">Loading {title}</span>;
}
