import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { explain } from "@/features/auth/errors";
import { takeNext } from "@/features/auth/flow";
import { afterSignIn } from "@/features/auth/mfa";
import { createClient } from "@/lib/supabase/server";

const codeSchema = z.string().min(1).max(512);

/** Volta do Google: troca o código pela sessão. O PKCE amarra a troca a este navegador. */
export async function GET(request: NextRequest) {
  const next = await takeNext();
  const linking = next === "/account/security";
  const failed = linking
    ? "/account/security?erro=google"
    : "/login?erro=google";

  // Sem código: a pessoa desistiu na tela do Google, ou ele recusou.
  const code = codeSchema.safeParse(request.nextUrl.searchParams.get("code"));
  if (!code.success) redirect(failed);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code.data);
  if (error) {
    explain("google.callback", error); // só registra
    redirect(failed);
  }
  redirect(afterSignIn(data.user, next));
}
