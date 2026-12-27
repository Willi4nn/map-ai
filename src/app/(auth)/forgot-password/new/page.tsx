import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPage } from "@/features/auth/auth-page";
import { NewPasswordForm } from "@/features/auth/forms";
import { getUser, hasRecentEmailCode, needsMfa } from "@/lib/auth";

export const metadata: Metadata = { title: "Senha nova" };

export default async function NewPasswordPage() {
  const user = (await getUser()) ?? redirect("/forgot-password");
  if (await needsMfa(user)) redirect("/login/mfa?next=/forgot-password/new");
  if (!(await hasRecentEmailCode())) redirect("/forgot-password");

  return (
    <AuthPage
      title="Escolha a senha nova"
      description="Ao salvar, os outros aparelhos saem da sua conta."
    >
      <NewPasswordForm />
    </AuthPage>
  );
}
