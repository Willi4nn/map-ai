import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPage } from "@/features/auth/auth-page";
import { MfaForm } from "@/features/auth/forms";
import { getUser, needsMfa } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Segunda etapa" };

export default async function MfaPage({
  searchParams,
}: PageProps<"/login/mfa">) {
  const user = (await getUser()) ?? redirect("/login");
  const { next } = await searchParams;
  const destination = safeNext(typeof next === "string" ? next : null);
  if (!(await needsMfa(user))) redirect(destination);

  return (
    <AuthPage
      title="Falta a segunda etapa"
      description="Abra seu aplicativo autenticador e digite o código do MapAI. Vale o de qualquer aparelho que você cadastrou."
    >
      <MfaForm next={destination} />
    </AuthPage>
  );
}
