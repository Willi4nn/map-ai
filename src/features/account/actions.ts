"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deleteOwnAccount } from "@/data/account";
import { env } from "@/env";
import type { AuthState } from "@/features/auth/actions";
import { explain, UNAVAILABLE, WRONG_CODE } from "@/features/auth/errors";
import { setNext } from "@/features/auth/flow";
import { afterSignIn, verifyAppCode } from "@/features/auth/mfa";
import {
  appCodeSchema,
  captchaSchema,
  emailCodeSchema,
  emailSchema,
  firstError,
  newPasswordSchema,
} from "@/features/auth/schemas";
import { hasRecentSignIn, requireUser } from "@/lib/auth";
import { createClient, createStatelessClient } from "@/lib/supabase/server";

const PAGE = "/account/security";

const passwordSchema = z.object({
  current: z.string().min(1, "Digite a senha atual.").max(200),
  password: newPasswordSchema,
  captchaToken: captchaSchema,
});

export async function changePassword(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const user = await requireUser();
  const parsed = passwordSchema.safeParse({
    ...Object.fromEntries(formData),
    captchaToken: formData.get("cf-turnstile-response") ?? undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { current, password, captchaToken } = parsed.data;

  // Numa sessão aberta por código de e-mail, o Supabase troca a senha sem olhar
  // `current_password`. Por isso a senha atual é conferida aqui, com um login.
  // Ele vira a sessão da pessoa, porque o Supabase só aceita a troca em sessão
  // recente. Com a segunda etapa não: ela se perderia, então é um login à parte.
  const supabase = await createClient();
  const checker = user.aal === "aal2" ? createStatelessClient() : supabase;
  const check = await checker.auth.signInWithPassword({
    email: user.email,
    password: current,
    options: { captchaToken },
  });
  if (check.error?.code === "invalid_credentials")
    return { error: "A senha atual não está certa." };
  if (check.error)
    return { error: explain("account.password.check", check.error) };

  const { error } = await supabase.auth.updateUser({
    password,
    current_password: current,
  });
  if (error) return { error: explain("account.password", error) };
  await supabase.auth.signOut({ scope: "others" });
  return { notice: "Senha trocada. Os outros aparelhos saem em até uma hora." };
}

export type EmailState = (AuthState & { newEmail?: string }) | null;

export async function requestEmailChange(
  _: EmailState,
  formData: FormData,
): Promise<EmailState> {
  const user = await requireUser();
  const email = emailSchema.safeParse(formData.get("newEmail"));
  if (!email.success) return { error: firstError(email.error) };
  if (email.data.toLowerCase() === user.email.toLowerCase())
    return { error: "Esse já é o seu e-mail." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ email: email.data });
  // E-mail de outra conta segue igual, para não revelar que ela existe. O limite
  // de envio também: ele só acontece quando o e-mail está livre.
  const hidden = ["email_exists", "over_email_send_rate_limit"];
  if (error && !hidden.includes(error.code ?? ""))
    return { error: explain("account.email", error) };
  return {
    newEmail: email.data,
    notice: `Se ${email.data} puder ser usado, chega um código nele e outro no e-mail atual.`,
  };
}

const emailCodesSchema = z.object({
  newEmail: emailSchema,
  currentCode: emailCodeSchema,
  newCode: emailCodeSchema,
});

/** `currentOk`: o código do e-mail atual já foi aceito, e só vale uma vez. */
export type ConfirmEmailState = { error?: string; currentOk?: boolean } | null;

export async function confirmEmailChange(
  previous: ConfirmEmailState,
  formData: FormData,
): Promise<ConfirmEmailState> {
  const user = await requireUser();
  const currentOk = previous?.currentOk === true;
  const parsed = emailCodesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error), currentOk };

  const { newEmail, currentCode, newCode } = parsed.data;
  const supabase = await createClient();
  const type = "email_change";
  if (!currentOk) {
    const { error } = await supabase.auth.verifyOtp({
      email: user.email,
      token: currentCode,
      type,
    });
    if (error) return { error: explain("account.email.verify", error) };
  }
  const { data, error } = await supabase.auth.verifyOtp({
    email: newEmail,
    token: newCode,
    type,
  });
  if (error)
    return { error: explain("account.email.verify", error), currentOk: true };
  // Sem usuário na resposta, ainda faltava o outro código: nada foi trocado.
  if (data.user?.email?.toLowerCase() !== newEmail.toLowerCase())
    return { error: WRONG_CODE };

  // A troca abre uma sessão nova: quem tem autenticador confirma de novo.
  revalidatePath("/", "layout");
  redirect(afterSignIn(data.user, `${PAGE}?ok=email`));
}

/** Sai e volta para cá: prova quem é antes de criar um jeito novo de entrar. */
export async function signInAgain() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/login?next=${PAGE}`);
}

export async function connectGoogle() {
  await requireUser();
  if (!(await hasRecentSignIn())) redirect(PAGE);
  await setNext(PAGE);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.linkIdentity({
    provider: "google",
    options: {
      redirectTo: `${env.APP_URL}/auth/callback`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect(`${PAGE}?erro=google`);
  redirect(data.url);
}

export async function disconnectGoogle(): Promise<AuthState> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) return { error: explain("account.google", error) };

  const google = data.identities.find((i) => i.provider === "google");
  if (!google) return null;
  if (data.identities.length < 2)
    return {
      error:
        "O Google é a única entrada ligada a esta conta, então não dá para desconectar.",
    };
  const result = await supabase.auth.unlinkIdentity(google);
  if (result.error)
    return { error: explain("account.google.unlink", result.error) };
  revalidatePath(PAGE);
  return { notice: "Google desconectado." };
}

export type EnrollState = {
  error?: string;
  device?: { id: string; name: string; qrCode: string; secret: string };
} | null;

export async function startDevice(
  _: EnrollState,
  formData: FormData,
): Promise<EnrollState> {
  await requireUser();
  if (!(await hasRecentSignIn())) redirect(PAGE);
  const name = z
    .string()
    .trim()
    .min(1, "Dê um nome ao aparelho.")
    .max(40, "Use um nome com até 40 letras.")
    .safeParse(formData.get("name"));
  if (!name.success) return { error: firstError(name.error) };

  const supabase = await createClient();
  const { data: account } = await supabase.auth.getUser();
  // Cadastro que ficou pela metade não protege nada e ocupa o nome.
  for (const factor of account.user?.factors ?? [])
    if (factor.status === "unverified")
      await supabase.auth.mfa.unenroll({ factorId: factor.id });

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: name.data,
    issuer: "MapAI",
  });
  if (error) return { error: explain("account.mfa.enroll", error) };
  const { qr_code: qrCode, secret } = data.totp;
  return { device: { id: data.id, name: name.data, qrCode, secret } };
}

const deviceCodeSchema = z.object({ id: z.uuid(), code: appCodeSchema });

export async function confirmDevice(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  await requireUser();
  const parsed = deviceCodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId: parsed.data.id,
    code: parsed.data.code,
  });
  if (error) return { error: explain("account.mfa.confirm", error) };
  revalidatePath(PAGE);
  return { notice: "Aparelho cadastrado." };
}

export async function removeDevice(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  await requireUser();
  const parsed = deviceCodeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };

  // Pede um código na hora: uma sessão esquecida aberta não tira a proteção.
  const supabase = await createClient();
  const wrong = await verifyAppCode(supabase, parsed.data.code);
  if (wrong) return { error: wrong };
  const { error } = await supabase.auth.mfa.unenroll({
    factorId: parsed.data.id,
  });
  if (error) return { error: explain("account.mfa.remove", error) };
  revalidatePath(PAGE);
  return { notice: "Aparelho removido." };
}

export async function signOutOthers(): Promise<AuthState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) return { error: explain("account.sessions", error) };
  return {
    notice: "Pronto. Os outros aparelhos saem em até uma hora.",
  };
}

export async function signOutEverywhere(): Promise<AuthState> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) return { error: explain("account.sessions.all", error) };
  redirect("/login");
}

export type DeleteState = { error?: string; sent?: boolean } | null;

export async function requestDeletion(
  _: DeleteState,
  formData: FormData,
): Promise<DeleteState> {
  const user = await requireUser();
  const captcha = captchaSchema.safeParse(
    formData.get("cf-turnstile-response") ?? undefined,
  );
  if (!captcha.success) return { error: firstError(captcha.error) };

  const { error } = await createStatelessClient().auth.signInWithOtp({
    email: user.email,
    options: { shouldCreateUser: false, captchaToken: captcha.data },
  });
  if (error) return { error: explain("account.delete.code", error) };
  return { sent: true };
}

/** O código no e-mail prova quem é, com ou sem senha na conta. */
export async function deleteAccount(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const user = await requireUser();
  const code = emailCodeSchema.safeParse(formData.get("code"));
  if (!code.success) return { error: firstError(code.error) };

  const { data, error } = await createStatelessClient().auth.verifyOtp({
    email: user.email,
    token: code.data,
    type: "email",
  });
  if (error) return { error: explain("account.delete.verify", error) };
  if (data.user?.id !== user.sub) return { error: UNAVAILABLE };

  try {
    await deleteOwnAccount(user);
  } catch (cause) {
    console.error(
      "account.delete",
      cause instanceof Error ? cause.name : "erro",
    );
    return { error: UNAVAILABLE };
  }
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
