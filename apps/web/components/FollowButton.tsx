"use client";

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
    <button
      type="button"
      className="btn"
      data-variant={following ? "ghost" : undefined}
      onClick={toggle}
      disabled={busy}
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}
