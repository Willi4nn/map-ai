import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { env } from "@/env";
import { Security } from "@/features/account/security";
import { signOut } from "@/features/auth/actions";
import { TopBar } from "@/features/shell/top-bar";
import { hasRecentSignIn, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Segurança da conta" };

export default async function SecurityPage({
  searchParams,
}: PageProps<"/account/security">) {
  await requireUser();
  const { erro, ok } = await searchParams;
  const supabase = await createClient();
  // Pergunta ao Supabase: o cookie não serve para listar aparelhos e contas.
  const { data, error } = await supabase.auth.getUser();
  if (error && (error.status ?? 500) >= 500) throw error; // falha do servidor
  if (!data.user) return <SessionEnded />;

  const { email = "", identities = [], factors = [] } = data.user;
  const google = identities.find((i) => i.provider === "google");

  return (
    <>
      <TopBar />
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 pb-12">
          <h1 className="font-semibold text-2xl">Segurança da conta</h1>
          {erro === "google" ? (
            <FieldError>
              Não deu para conectar o Google. Tente de novo. Se essa conta do
              Google já é usada em outra conta do MapAI, ela não pode ser
              conectada aqui.
            </FieldError>
          ) : null}
          {ok === "email" ? (
            <output className="block text-sm">
              E-mail trocado. Avisamos nos dois endereços.
            </output>
          ) : null}
          <Security
            email={email}
            hasPassword={identities.some((i) => i.provider === "email")}
            google={google ? String(google.identity_data?.email ?? "") : null}
            devices={factors
              .filter((f) => f.status === "verified")
              .map((f) => ({ id: f.id, name: f.friendly_name ?? "Aparelho" }))}
            siteKey={env.TURNSTILE_SITE_KEY}
            recent={await hasRecentSignIn()}
          />
        </div>
      </div>
    </>
  );
}

/** O token ainda vale por até uma hora: só o botão limpa o cookie e leva ao login. */
function SessionEnded() {
  return (
    <>
      <TopBar />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        <h1 className="font-semibold text-2xl">Sua sessão foi encerrada</h1>
        <p className="text-muted-foreground text-sm">
          Isso acontece quando a senha muda ou quando você sai da conta em outro
          aparelho.
        </p>
        <form action={signOut}>
          <Button type="submit" size="lg">
            Entrar de novo
          </Button>
        </form>
      </div>
    </>
  );
}
