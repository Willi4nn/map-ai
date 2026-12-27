import type { Metadata } from "next";
import { env } from "@/env";
import { AuthPage } from "@/features/auth/auth-page";
import { RecoveryForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Criar senha nova" };

export default function ForgotPasswordPage() {
  return (
    <AuthPage
      title="Criar senha nova"
      description="Mandamos um código para o seu e-mail. Serve também para quem só entra com o Google e quer ter uma senha."
    >
      <RecoveryForm siteKey={env.TURNSTILE_SITE_KEY} />
    </AuthPage>
  );
}
