import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { readAccessToken } from "@/lib/session";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const token = await readAccessToken();
  if (token) redirect("/");
  return <OnboardingFlow />;
}
