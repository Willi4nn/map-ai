"use client";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { AuthState } from "./actions";
import { PASSWORD_MIN } from "./schemas";

type InputProps = React.ComponentProps<typeof Input> & {
  id: string;
  label: string;
  hint?: string;
};

export function TextField({ label, hint, id, ...props }: InputProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} name={id} required aria-describedby={hintId} {...props} />
      {hint ? <FieldDescription id={hintId}>{hint}</FieldDescription> : null}
    </Field>
  );
}

export function EmailField(props: Partial<InputProps>) {
  return (
    <TextField
      id="email"
      label="E-mail"
      type="email"
      autoComplete="email"
      spellCheck={false}
      {...props}
    />
  );
}

export function NewPasswordField(props: Partial<InputProps>) {
  return (
    <TextField
      id="password"
      label="Senha"
      type="password"
      autoComplete="new-password"
      minLength={PASSWORD_MIN}
      hint={`Use pelo menos ${PASSWORD_MIN} caracteres. Uma frase funciona bem.`}
      {...props}
    />
  );
}

export function CodeField({
  length,
  ...props
}: Partial<InputProps> & { length: number }) {
  return (
    <TextField
      id="code"
      label={`Código de ${length} números`}
      inputMode="numeric"
      autoComplete="one-time-code"
      spellCheck={false}
      maxLength={length + 2} // sobra para espaços colados junto
      {...props}
    />
  );
}

/** Erro e aviso do último envio, lidos em voz alta pelo leitor de tela. */
export function FormResult({ state }: { state: AuthState }) {
  return (
    <>
      {state?.error ? <FieldError>{state.error}</FieldError> : null}
      <output className="block text-muted-foreground text-sm empty:hidden">
        {state?.notice}
      </output>
    </>
  );
}

export function SubmitButton({
  busy,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { busy: boolean }) {
  return (
    <Button type="submit" size="lg" disabled={busy} {...props}>
      {busy ? <Spinner data-icon="inline-start" /> : null}
      {children}
    </Button>
  );
}
