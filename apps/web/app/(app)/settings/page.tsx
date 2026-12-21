import type { Profile } from "@lume/shared";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/SettingsForm";
import { apiGet } from "@/lib/server-api";
import { readAccessToken } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const token = await readAccessToken();
  if (!token) redirect("/login");
  const profile = await apiGet<Profile>("/v1/users/me", token);
  if (!profile.ok)
    return (
      <div className="notice" data-tone="danger">
        {profile.message}
      </div>
    );

  return (
    <div className="feed">
      <header className="page-head">
        <div>
          <p className="page-kicker">Account</p>
          <h1 className="page-title">Settings</h1>
        </div>
      </header>
      <div className="card" style={{ padding: 20 }}>
        <SettingsForm profile={profile.data} />
      </div>
    </div>
  );
}
