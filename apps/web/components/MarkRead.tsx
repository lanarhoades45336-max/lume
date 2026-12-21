"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function MarkRead() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      className="btn"
      data-variant="ghost"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/v1/notifications/read", { method: "POST" }).catch(() => null);
        router.refresh();
        setBusy(false);
      }}
    >
      Mark all read
    </button>
  );
}
