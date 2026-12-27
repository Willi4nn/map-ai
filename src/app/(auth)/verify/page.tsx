import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { AuthPage } from "@/features/auth/auth-page";
import { getPending } from "@/features/auth/flow";
import { VerifyForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Digite o código" };

export default async function VerifyPage({
  searchParams,
}: PageProps<"/verify">) {
  const { email } = (await getPending()) ?? redirect("/login");
  const { novo } = await searchParams;

  return (
    <AuthPage
      title="Digite o código"
      description={
        novo
          ? `Falta confirmar ${email}. Peça um código novo abaixo.`
          : `Se ${email} puder receber um código, ele chega em instantes e vale por 15 minutos. Olhe também no spam.`
      }
    >
      <VerifyForm siteKey={env.TURNSTILE_SITE_KEY} />
    </AuthPage>
  );
}
