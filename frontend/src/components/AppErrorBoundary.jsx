import { Component } from "react";

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("CampusGhana application error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main role="alert" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div>
            <h1>CampusGhana encountered a problem</h1>
            <p style={{ margin: "12px 0" }}>Please refresh the page to try again.</p>
            <button type="button" onClick={() => window.location.reload()} style={{ padding: "10px 16px", cursor: "pointer" }}>
              Refresh page
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
