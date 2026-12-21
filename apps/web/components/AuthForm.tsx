"use client";

import { Button, FormError, Input } from "@lume/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const payload =
      mode === "login" ? { email, password } : { email, password, handle, displayName };
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        setError(body?.message ?? "That did not work. Check your details.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("The server is unreachable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      {mode === "register" ? (
        <>
          <Input
            label="Display name"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            required
            minLength={2}
            maxLength={60}
            autoComplete="name"
          />
          <Input
            label="Handle"
            value={handle}
            onChange={(event) => setHandle(event.target.value.toLowerCase())}
            required
            pattern="[a-z0-9_]{3,24}"
            title="3-24 characters: lowercase letters, numbers, underscore"
            autoComplete="username"
          />
        </>
      ) : null}
      <Input
        label="Email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
        autoComplete="email"
      />
      <Input
        label="Password"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
        minLength={mode === "register" ? 12 : 8}
        autoComplete={mode === "register" ? "new-password" : "current-password"}
      />
      {error ? <FormError>{error}</FormError> : null}
      <Button type="submit" loading={busy} fullWidth>
        {mode === "login" ? "Sign in" : "Create account"}
      </Button>
    </form>
  );
}
