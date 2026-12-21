import { LinkButton } from "@lume/ui";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="feed">
      <div className="card" style={{ padding: 24 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h1 className="page-title">You are offline</h1>
          <ThemeToggle />
        </div>
        <p className="muted">
          Lume keeps your draft and the last feed on this device. Reconnect to publish or refresh.
        </p>
        <LinkButton href="/" className="btn">
          Try the feed again
        </LinkButton>
      </div>
    </main>
  );
}
