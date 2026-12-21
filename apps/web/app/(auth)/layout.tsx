import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-wrap">
      <section className="auth-art">
        <Link href="/" className="brand" style={{ color: "#fff", fontSize: 22 }}>
          <span className="brand-mark" />
          Lume
        </Link>
        <h1>Light, kept.</h1>
        <p>
          A quiet social network for photographs and short films. No algorithm, no autoplay noise —
          just the work people chose to share.
        </p>
      </section>
      <section className="auth-panel">{children}</section>
    </div>
  );
}
