import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

export type User = { sub: string; aal: string; email: string };

/** Confere a assinatura do token. Devolve null para quem não entrou. */
export const getUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;

  const { sub, aal, email } = data.claims;
  return { sub, aal: aal ?? "aal1", email: email ?? "" };
});

/** Para páginas e ações: quem não entrou vai para /login. */
export async function requireUser(): Promise<User> {
  // A ida para /login/mfa entra junto com a tela de segunda etapa.
  return (await getUser()) ?? redirect("/login");
}
