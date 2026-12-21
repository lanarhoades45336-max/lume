"use client";

import type { Profile } from "@lume/shared";
import { Button, FormError, Input, Textarea } from "@lume/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function SettingsForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      await api<Profile>("/v1/users/me", {
        method: "PATCH",
        body: JSON.stringify({ displayName: displayName.trim(), bio: bio.trim() }),
      });
      setStatus("Saved.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={save}>
      <Input
        label="Display name"
        value={displayName}
        onChange={(event) => setDisplayName(event.target.value)}
        minLength={2}
        maxLength={60}
        required
      />
      <Textarea
        label="Bio"
        value={bio}
        onChange={(event) => setBio(event.target.value)}
        maxLength={280}
        placeholder="A line or two about what you shoot."
      />
      <div className="row">
        <Button type="submit" loading={busy}>
          Save profile
        </Button>
        {status ? <span className="muted">{status}</span> : null}
      </div>
      {error ? <FormError>{error}</FormError> : null}
      <p className="muted" style={{ fontSize: 13 }}>
        Handle @{profile.handle} is permanent in this build. Avatar and cover images use the same
        upload pipeline as posts.
      </p>
    </form>
  );
}
