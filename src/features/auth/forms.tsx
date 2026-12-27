"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldGroup, FieldSeparator } from "@/components/ui/field";
import {
  type AuthState,
  requestRecovery,
  resendCode,
  setNewPassword,
  signIn,
  signInWithGoogle,
  signOut,
  signUp,
  verifyCode,
  verifyMfa,
} from "./actions";
import {
  CodeField,
  EmailField,
  FormResult,
  NewPasswordField,
  SubmitButton,
  TextField,
} from "./form-parts";
import { GoogleButton } from "./google-button";
import { Captcha } from "./turnstile";

type WithCaptcha = { siteKey: string };
const LINK = "rounded-sm text-foreground underline underline-offset-4";

function Google({ next }: { next?: string }) {
  return (
    <>
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next ?? ""} />
        <GoogleButton>Continuar com o Google</GoogleButton>
      </form>
      <FieldSeparator>ou</FieldSeparator>
    </>
  );
}

export function LoginForm({ siteKey, next }: WithCaptcha & { next: string }) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    signIn,
    null,
  );
  return (
    <>
      <Google next={next} />
      <form action={action}>
        <input type="hidden" name="next" value={next} />
        <FieldGroup>
          <EmailField defaultValue={state?.email} />
          <TextField
            id="password"
            label="Senha"
            type="password"
            autoComplete="current-password"
          />
          <Captcha siteKey={siteKey} result={state} />
          <FormResult state={state} />
          <SubmitButton busy={busy}>Entrar</SubmitButton>
        </FieldGroup>
      </form>
      <p className="flex flex-wrap justify-between gap-2 text-muted-foreground text-sm">
        <Link href="/forgot-password" className={LINK}>
          Esqueci a senha
        </Link>
        <Link href="/signup" className={LINK}>
          Criar conta
        </Link>
      </p>
    </>
  );
}

export function SignupForm({ siteKey }: WithCaptcha) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    signUp,
    null,
  );
  return (
    <>
      <Google />
      <form action={action}>
        <FieldGroup>
          <EmailField defaultValue={state?.email} />
          <NewPasswordField />
          <Captcha siteKey={siteKey} result={state} />
          <FormResult state={state} />
          <SubmitButton busy={busy}>Criar conta</SubmitButton>
        </FieldGroup>
      </form>
      <p className="text-muted-foreground text-sm">
        Já tem conta?{" "}
        <Link href="/login" className={LINK}>
          Entrar
        </Link>
      </p>
    </>
  );
}

export function VerifyForm({ siteKey }: WithCaptcha) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    verifyCode,
    null,
  );
  const [resent, resend, resending] = useActionState<AuthState, FormData>(
    resendCode,
    null,
  );
  return (
    <>
      <form action={action}>
        <FieldGroup>
          <CodeField length={8} />
          <FormResult state={state} />
          <SubmitButton busy={busy}>Continuar</SubmitButton>
        </FieldGroup>
      </form>
      <form action={resend} className="flex flex-col gap-3">
        <Captcha siteKey={siteKey} result={resent} />
        <FormResult state={resent} />
        <SubmitButton busy={resending} variant="outline">
          Mandar outro código
        </SubmitButton>
      </form>
      <p className="text-muted-foreground text-sm">
        E-mail errado?{" "}
        <Link href="/login" className={LINK}>
          Voltar para o começo
        </Link>
      </p>
    </>
  );
}

export function RecoveryForm({ siteKey }: WithCaptcha) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    requestRecovery,
    null,
  );
  return (
    <>
      <form action={action}>
        <FieldGroup>
          <EmailField defaultValue={state?.email} />
          <Captcha siteKey={siteKey} result={state} />
          <FormResult state={state} />
          <SubmitButton busy={busy}>Mandar código</SubmitButton>
        </FieldGroup>
      </form>
      <p className="text-sm">
        <Link href="/login" className={LINK}>
          Voltar para o login
        </Link>
      </p>
    </>
  );
}

export function NewPasswordForm() {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    setNewPassword,
    null,
  );
  return (
    <form action={action}>
      <FieldGroup>
        <NewPasswordField label="Senha nova" />
        <FormResult state={state} />
        <SubmitButton busy={busy}>Salvar senha</SubmitButton>
      </FieldGroup>
    </form>
  );
}

export function MfaForm({ next }: { next: string }) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    verifyMfa,
    null,
  );
  return (
    <>
      <form action={action}>
        <input type="hidden" name="next" value={next} />
        <FieldGroup>
          <CodeField length={6} />
          <FormResult state={state} />
          <SubmitButton busy={busy}>Continuar</SubmitButton>
        </FieldGroup>
      </form>
      <form action={signOut}>
        <Button type="submit" variant="ghost">
          Entrar com outra conta
        </Button>
      </form>
    </>
  );
}
