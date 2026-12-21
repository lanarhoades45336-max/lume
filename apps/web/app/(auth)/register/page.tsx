import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/AuthForm";

export const metadata: Metadata = { title: "Join Lume" };

export default function RegisterPage() {
  return (
    <div className="auth-card">
      <div>
        <p className="page-kicker">Join Lume</p>
        <h1 style={{ fontSize: 32, marginTop: 6 }}>Make a place for your work</h1>
      </div>
      <AuthForm mode="register" />
      <p className="muted" style={{ fontSize: 14 }}>
        Already have an account?{" "}
        <Link className="hashtag" href="/login">
          Sign in
        </Link>
      </p>
    </div>
  );
}
