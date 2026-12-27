import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FieldError } from "@/components/ui/field";
import { env } from "@/env";
import { AuthPage } from "@/features/auth/auth-page";
import { LoginForm } from "@/features/auth/forms";
import { getUser } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, erro } = await searchParams;
  const destination = safeNext(typeof next === "string" ? next : null);
  if (await getUser()) redirect(destination);

  return (
    <AuthPage title="Entrar no MapAI">
      {erro === "google" ? (
        <FieldError>
          Não deu para entrar com o Google. Tente de novo, ou use e-mail e
          senha.
        </FieldError>
      ) : null}
      <LoginForm siteKey={env.TURNSTILE_SITE_KEY} next={destination} />
    </AuthPage>
  );
}
