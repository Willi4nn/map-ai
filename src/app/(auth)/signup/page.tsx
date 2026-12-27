import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/features/auth/auth-form";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignupPage() {
  if (await getUser()) redirect("/");
  return <AuthForm mode="signup" />;
}
