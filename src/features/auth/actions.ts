"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/env";
import { getUser, hasRecentEmailCode, needsMfa } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import { explain } from "./errors";
import { clearPending, getPending, setNext, setPending } from "./flow";
import { afterSignIn, verifyAppCode } from "./mfa";
import {
  appCodeSchema,
  captchaSchema,
  emailCodeSchema,
  emailSchema,
  firstError,
  newPasswordSchema,
} from "./schemas";

export type AuthState = {
  error?: string;
  notice?: string;
  email?: string;
} | null;

const fields = (formData: FormData) => ({
  ...Object.fromEntries(formData),
  captchaToken: formData.get("cf-turnstile-response") ?? undefined,
});
const typedEmail = (formData: FormData) =>
  String(formData.get("email") ?? "").slice(0, 320);

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
  captchaToken: captchaSchema,
  next: z.string().optional(),
});

export async function signIn(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = typedEmail(formData);
  const parsed = signInSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error), email };

  const { password, captchaToken, next } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password,
    options: { captchaToken },
  });
  // Só chega aqui quem acertou a senha: não revela nada a outra pessoa.
  if (error?.code === "email_not_confirmed") {
    await setPending({ email: parsed.data.email, flow: "signup" });
    redirect("/verify?novo=1");
  }
  if (error?.code === "invalid_credentials")
    return { error: "E-mail ou senha inválidos.", email };
  if (error) return { error: explain("login.password", error), email };
  redirect(afterSignIn(data.user, safeNext(next)));
}

const signUpSchema = z.object({
  email: emailSchema,
  password: newPasswordSchema,
  captchaToken: captchaSchema,
});

export async function signUp(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = typedEmail(formData);
  const parsed = signUpSchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error), email };

  const { password, captchaToken } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password,
    options: { captchaToken },
  });
  // Conta que já existe, ou e-mail pedido há pouco: a mesma tela de conta nova.
  const hidden = ["user_already_exists", "over_email_send_rate_limit"];
  if (error && !hidden.includes(error.code ?? ""))
    return { error: explain("signup", error), email };

  await setPending({ email: parsed.data.email, flow: "signup" });
  redirect("/verify");
}

const emailOnlySchema = z.object({
  email: emailSchema,
  captchaToken: captchaSchema,
});

export async function requestRecovery(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = typedEmail(formData);
  const parsed = emailOnlySchema.safeParse(fields(formData));
  if (!parsed.success) return { error: firstError(parsed.error), email };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    { captchaToken: parsed.data.captchaToken },
  );
  // O limite por e-mail só existe para conta que existe: não pode aparecer.
  if (error && error.code !== "over_email_send_rate_limit")
    return { error: explain("recovery", error), email };

  await setPending({ email: parsed.data.email, flow: "recovery" });
  redirect("/verify");
}

export async function verifyCode(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const pending = await getPending();
  if (!pending) redirect("/login");
  const code = emailCodeSchema.safeParse(formData.get("code"));
  if (!code.success) return { error: firstError(code.error) };

  const { email, flow } = pending;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: code.data,
    type: flow,
  });
  if (error) return { error: explain("verify", error) };

  await clearPending();
  const next = flow === "recovery" ? "/forgot-password/new" : "/";
  redirect(afterSignIn(data.user, next));
}

export async function resendCode(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const pending = await getPending();
  if (!pending) redirect("/login");
  const captcha = captchaSchema.safeParse(
    formData.get("cf-turnstile-response") ?? undefined,
  );
  if (!captcha.success) return { error: firstError(captcha.error) };

  const { email, flow } = pending;
  const options = { captchaToken: captcha.data };
  const supabase = await createClient();
  const { error } =
    flow === "signup"
      ? await supabase.auth.resend({ type: "signup", email, options })
      : await supabase.auth.resetPasswordForEmail(email, options);
  if (error && error.code !== "over_email_send_rate_limit")
    return { error: explain("resend", error) };
  return {
    notice:
      "Se o e-mail puder receber um código, ele chega em instantes. Dá para pedir um por minuto.",
  };
}

/** Senha nova depois do código de recuperação. Encerra as outras sessões. */
export async function setNewPassword(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const user = (await getUser()) ?? redirect("/forgot-password");
  if (await needsMfa(user)) redirect("/login/mfa?next=/forgot-password/new");
  if (!(await hasRecentEmailCode())) redirect("/forgot-password");
  const password = newPasswordSchema.safeParse(formData.get("password"));
  if (!password.success) return { error: firstError(password.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: explain("recovery.password", error) };
  await supabase.auth.signOut({ scope: "others" });
  redirect("/");
}

export async function verifyMfa(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!(await getUser())) redirect("/login");
  const code = appCodeSchema.safeParse(formData.get("code"));
  if (!code.success) return { error: firstError(code.error) };

  const error = await verifyAppCode(await createClient(), code.data);
  if (error) return { error };
  redirect(safeNext(String(formData.get("next") ?? "")));
}

/** Vai ao Google com PKCE. A volta é em /auth/callback. */
export async function signInWithGoogle(formData: FormData) {
  await setNext(String(formData.get("next") ?? ""));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${env.APP_URL}/auth/callback`,
      // Deixa escolher a conta em computador compartilhado.
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?erro=google");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
