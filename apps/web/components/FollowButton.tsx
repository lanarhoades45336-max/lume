"use client";

import { Button } from "@lume/ui";
import { useState } from "react";
import { api } from "@/lib/client";

type Props = { handle: string; initialFollowing: boolean; signedIn: boolean };

export function FollowButton({ handle, initialFollowing, signedIn }: Props) {
  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);

  async function toggle(): Promise<void> {
    if (!signedIn) {
      window.location.href = "/login";
      return;
    }
    setBusy(true);
    const next = !following;
    setFollowing(next);
    try {
      await api(`/v1/users/${handle}/follow`, { method: next ? "POST" : "DELETE" });
    } catch {
      setFollowing(!next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant={following ? "ghost" : "primary"}
      onClick={toggle}
      loading={busy}
      className="btn"
    >
      {following ? "Following" : "Follow"}
    </Button>
  );
}
