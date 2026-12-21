import Link from "next/link";

export default function NotFound() {
  return (
    <div className="auth-panel" style={{ minHeight: "100dvh" }}>
      <div className="auth-card" style={{ textAlign: "center", justifyItems: "center" }}>
        <span className="brand-mark" style={{ width: 44, height: 44 }} />
        <h1 style={{ fontSize: 34 }}>That light is gone</h1>
        <p className="muted">The page you asked for does not exist.</p>
        <Link className="btn" href="/">
          Back to the feed
        </Link>
      </div>
    </div>
  );
}
