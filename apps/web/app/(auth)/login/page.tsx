import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="auth-card">
      <div>
        <p className="page-kicker">Welcome back</p>
        <h1 style={{ fontSize: 32, marginTop: 6 }}>Sign in to Lume</h1>
      </div>
      <AuthForm mode="login" />
      <p className="muted" style={{ fontSize: 14 }}>
        New here?{" "}
        <Link className="hashtag" href="/register">
          Create an account
        </Link>
      </p>
      <p className="notice" style={{ fontSize: 13 }}>
        Demo account: <strong>ada@lume.app</strong> / <strong>lume2026light</strong>
      </p>
    </div>
  );
}
