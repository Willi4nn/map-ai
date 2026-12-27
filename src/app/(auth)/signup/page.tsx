import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { AuthPage } from "@/features/auth/auth-page";
import { SignupForm } from "@/features/auth/forms";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignupPage() {
  if (await getUser()) redirect("/");
  return (
    <AuthPage title="Criar conta no MapAI">
      <SignupForm siteKey={env.TURNSTILE_SITE_KEY} />
    </AuthPage>
  );
}
