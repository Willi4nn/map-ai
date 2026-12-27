"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { type AuthState, signIn, signUp } from "./actions";

const TEXT = {
  login: {
    title: "Entrar no MapAI",
    submit: "Entrar",
    other: "Ainda não tem conta?",
    link: "Criar conta",
    href: "/signup",
  },
  signup: {
    title: "Criar conta no MapAI",
    submit: "Criar conta",
    other: "Já tem conta?",
    link: "Entrar",
    href: "/login",
  },
} as const;

export function AuthForm({
  mode,
  notice,
}: {
  mode: keyof typeof TEXT;
  notice?: string;
}) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    mode === "login" ? signIn : signUp,
    null,
  );
  const email = useRef<HTMLInputElement>(null);
  const text = TEXT[mode];

  useEffect(() => {
    if (state) email.current?.focus();
  }, [state]);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form action={action} className="flex w-full max-w-sm flex-col gap-6">
        <h1 className="text-balance font-semibold text-2xl">{text.title}</h1>
        {notice ? (
          <output className="block text-muted-foreground text-sm">
            {notice}
          </output>
        ) : null}
        <FieldGroup>
          <Field data-invalid={Boolean(state)}>
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              ref={email}
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              required
              defaultValue={state?.email}
              aria-invalid={Boolean(state)}
              aria-describedby={state ? "auth-error" : undefined}
            />
          </Field>
          <Field data-invalid={Boolean(state)}>
            <FieldLabel htmlFor="password">Senha</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              minLength={mode === "signup" ? 8 : undefined}
              aria-invalid={Boolean(state)}
              aria-describedby={state ? "auth-error" : undefined}
            />
            {mode === "signup" ? (
              <FieldDescription>Use pelo menos 8 caracteres.</FieldDescription>
            ) : null}
          </Field>
          {state ? (
            <FieldError id="auth-error">{state.error}</FieldError>
          ) : null}
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? <Spinner data-icon="inline-start" /> : null}
            {text.submit}
          </Button>
        </FieldGroup>
        <p className="text-muted-foreground text-sm">
          {text.other}{" "}
          <Link
            href={text.href}
            className="rounded-sm text-foreground underline underline-offset-4"
          >
            {text.link}
          </Link>
        </p>
      </form>
    </main>
  );
}
