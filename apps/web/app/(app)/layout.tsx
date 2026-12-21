import { Nav } from "@/components/Nav";
import { currentUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <div className="shell">
      <Nav user={user} />
      <main className="main">
        <div className="main-inner">{children}</div>
      </main>
    </div>
  );
}
