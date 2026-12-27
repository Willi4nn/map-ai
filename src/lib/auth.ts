import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isMfaSatisfied } from "@/data/account";
import { safeNext } from "./safe-next";
import { createClient } from "./supabase/server";

export type User = { sub: string; aal: string; email: string };

/** Confere a assinatura do token. Devolve null para quem não entrou. */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims.role !== "authenticated") return null;

  const { sub, aal, email } = data.claims;
  return { sub, aal: aal ?? "aal1", email: email ?? "" };
});

/** Diz se ainda falta a segunda etapa. Quem decide é o banco, não o cookie. */
export const needsMfa = cache(
  async (user: User) => user.aal !== "aal2" && !(await isMfaSatisfied(user)),
);

const RECENT = 15 * 60; // segundos

/** A pessoa provou quem é há pouco? O horário vem do token e não muda ao renovar. */
async function provedRecently(method?: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const since = Date.now() / 1000 - RECENT;
  return (data?.claims.amr ?? []).some(
    (entry) =>
      typeof entry !== "string" &&
      (!method || entry.method === method) &&
      entry.timestamp >= since,
  );
}

/**
 * O Supabase deixa a sessão aberta por código de e-mail trocar a senha sem a
 * atual, e por tempo indeterminado: aqui tem prazo.
 */
export const hasRecentEmailCode = () => provedRecently("otp");

/**
 * Para criar um jeito novo de entrar na conta. Sem isso, quem achasse o
 * navegador aberto ligaria o próprio Google e teria acesso para sempre.
 */
export const hasRecentSignIn = () => provedRecently();

/** Para páginas e ações: manda para /login ou /login/mfa quando falta algo. */
export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (user && !(await needsMfa(user))) return user;
  // Quem preenche é o proxy.ts; o safeNext() cobre quem mandar outro valor.
  const next = encodeURIComponent(safeNext((await headers()).get("x-path")));
  redirect(`${user ? "/login/mfa" : "/login"}?next=${next}`);
}
