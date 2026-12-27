"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error: string; email: string } | null;

const credentials = z.object({
  email: z.email("Digite um e-mail válido, como nome@exemplo.com."),
  password: z
    .string()
    .min(8, "A senha precisa de pelo menos 8 caracteres.")
    .max(72, "A senha pode ter até 72 caracteres."),
});

const UNAVAILABLE = "Não consegui falar com o servidor. Tente de novo.";

function read(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const parsed = credentials.safeParse({
    email,
    password: formData.get("password"),
  });
  return { email, parsed };
}

export async function signIn(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { email, parsed } = read(formData);
  const wrong = { error: "E-mail ou senha incorretos.", email };
  if (!parsed.success) return wrong;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error)
    return error.status && error.status < 429
      ? wrong
      : { error: UNAVAILABLE, email };
  redirect("/");
}

export async function signUp(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { email, parsed } = read(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp(parsed.data);
  // Conta que já existe recebe a mesma resposta de conta nova.
  if (error && error.code !== "user_already_exists")
    return {
      error:
        error.code === "weak_password"
          ? "Essa senha é fácil de adivinhar. Escolha outra."
          : UNAVAILABLE,
      email,
    };
  // Se o cadastro já abriu sessão, fecha: todo mundo entra pela tela de login.
  if (!error) await supabase.auth.signOut({ scope: "local" });
  redirect("/login?cadastro=ok");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
