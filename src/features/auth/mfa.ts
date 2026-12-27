import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { explain, WRONG_CODE } from "./errors";

/**
 * Destino logo depois de entrar: quem tem autenticador passa antes pela segunda
 * etapa, sem perder para onde ia. É só o caminho; quem barra é o requireUser().
 */
export function afterSignIn(user: User | null, next: string): string {
  const hasDevice = user?.factors?.some((f) => f.status === "verified");
  return hasDevice ? `/login/mfa?next=${encodeURIComponent(next)}` : next;
}

/**
 * Confere o código em qualquer aparelho da conta e sobe a sessão para aal2.
 * Devolve a mensagem de erro, ou null se deu certo.
 */
export async function verifyAppCode(
  supabase: SupabaseClient,
  code: string,
): Promise<string | null> {
  // getUser() pergunta ao Supabase; a lista do cookie poderia ter sido editada.
  const { data, error } = await supabase.auth.getUser();
  if (error) return explain("mfa.factors", error);

  const factors = (data.user.factors ?? []).filter(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  for (const { id: factorId } of factors) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });
    if (!error) return null;
    const text = explain("mfa.verify", error);
    if (text !== WRONG_CODE) return text;
  }
  return WRONG_CODE;
}
