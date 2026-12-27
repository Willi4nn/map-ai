"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import type { AuthState } from "@/features/auth/actions";
import {
  CodeField,
  EmailField,
  FormResult,
  NewPasswordField,
  SubmitButton,
  TextField,
} from "@/features/auth/form-parts";
import { GoogleButton } from "@/features/auth/google-button";
import { Captcha } from "@/features/auth/turnstile";
import {
  type ConfirmEmailState,
  changePassword,
  confirmDevice,
  confirmEmailChange,
  connectGoogle,
  type DeleteState,
  deleteAccount,
  disconnectGoogle,
  type EmailState,
  type EnrollState,
  removeDevice,
  requestDeletion,
  requestEmailChange,
  signInAgain,
  signOutEverywhere,
  signOutOthers,
  startDevice,
} from "./actions";

export type Device = { id: string; name: string };
type Props = {
  email: string;
  hasPassword: boolean;
  google: string | null;
  devices: Device[];
  siteKey: string;
  /** Entrou há pouco: pode criar outro jeito de entrar na conta. */
  recent: boolean;
};

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-xl border p-4"
    >
      <div>
        <h2 id={id} className="font-medium">
          {title}
        </h2>
        <p className="wrap-break-word text-muted-foreground text-sm">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}

function Password({
  hasPassword,
  siteKey,
}: {
  hasPassword: boolean;
  siteKey: string;
}) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    changePassword,
    null,
  );
  const byCode = (
    <Link
      href="/forgot-password"
      className="w-fit rounded-sm text-sm underline underline-offset-4"
    >
      {hasPassword ? "Esqueci a senha atual" : "Criar ou trocar a senha"}
    </Link>
  );
  return (
    <Section
      id="senha"
      title="Senha"
      description={
        hasPassword
          ? "Trocar a senha tira os outros aparelhos da conta."
          : "Sua conta foi criada com o Google. Para ter uma senha, ou trocar a que já criou, use um código por e-mail."
      }
    >
      {hasPassword ? (
        <form action={action}>
          <FieldGroup>
            <TextField
              id="current"
              label="Senha atual"
              type="password"
              autoComplete="current-password"
            />
            <NewPasswordField label="Senha nova" />
            <Captcha siteKey={siteKey} result={state} />
            <FormResult state={state} />
            <SubmitButton busy={busy} className="w-fit">
              Trocar senha
            </SubmitButton>
          </FieldGroup>
        </form>
      ) : null}
      {byCode}
    </Section>
  );
}

/** Entrou há mais de 15 minutos: pede para entrar de novo antes de continuar. */
function SignInAgain({ children }: { children: string }) {
  return (
    <form action={signInAgain} className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">{children}</p>
      <Button type="submit" size="lg" variant="outline" className="w-fit">
        Entrar de novo
      </Button>
    </form>
  );
}

type Restart = { onRestart: () => void };

function Email({ email }: { email: string }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <Section id="email-atual" title="E-mail" description={`Hoje: ${email}`}>
      <EmailChange key={attempt} onRestart={() => setAttempt(attempt + 1)} />
    </Section>
  );
}

function EmailChange({ onRestart }: Restart) {
  const [asked, ask, asking] = useActionState<EmailState, FormData>(
    requestEmailChange,
    null,
  );
  const [done, confirm, confirming] = useActionState<
    ConfirmEmailState,
    FormData
  >(confirmEmailChange, null);

  if (!asked?.newEmail)
    return (
      <form action={ask}>
        <FieldGroup>
          <EmailField id="newEmail" label="E-mail novo" />
          <FormResult state={asked} />
          <SubmitButton busy={asking} className="w-fit">
            Trocar e-mail
          </SubmitButton>
        </FieldGroup>
      </form>
    );
  return (
    <form action={confirm}>
      <input type="hidden" name="newEmail" value={asked.newEmail} />
      <FieldGroup>
        <FormResult state={asked} />
        {done?.currentOk ? (
          <>
            {/* Já foi aceito e não vale de novo: segue só para completar o envio. */}
            <input type="hidden" name="currentCode" value="00000000" />
            <p className="text-sm">O código do e-mail atual já foi aceito.</p>
          </>
        ) : (
          <CodeField
            length={8}
            id="currentCode"
            label="Código do e-mail atual"
          />
        )}
        <CodeField length={8} id="newCode" label="Código do e-mail novo" />
        <FormResult state={done} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton busy={confirming}>Confirmar troca</SubmitButton>
          <Button type="button" size="lg" variant="ghost" onClick={onRestart}>
            Começar de novo
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

function Google({ google, recent }: Pick<Props, "google" | "recent">) {
  const [state, action, busy] = useActionState<AuthState>(
    disconnectGoogle,
    null,
  );
  return (
    <Section
      id="google"
      title="Google"
      description={
        google === null
          ? "Conecte para entrar com um clique."
          : `Conectado${google ? ` como ${google}` : ""}.`
      }
    >
      {google === null && !recent ? (
        <SignInAgain>
          Para conectar o Google, entre de novo na sua conta.
        </SignInAgain>
      ) : google === null ? (
        <form action={connectGoogle}>
          <GoogleButton>Conectar o Google</GoogleButton>
        </form>
      ) : (
        <form action={action}>
          <SubmitButton busy={busy} variant="outline">
            Desconectar o Google
          </SubmitButton>
        </form>
      )}
      <FormResult state={state} />
    </Section>
  );
}

function RemoveDevice({ id, name }: Device) {
  const [state, action, busy] = useActionState<AuthState, FormData>(
    removeDevice,
    null,
  );
  return (
    <li className="rounded-lg border p-3">
      <details>
        <summary className="cursor-pointer wrap-break-word rounded-sm font-medium text-sm">
          {name}
        </summary>
        <form action={action} className="pt-3">
          <input type="hidden" name="id" value={id} />
          <FieldGroup>
            <CodeField
              length={6}
              id={`remove-${id}`}
              name="code"
              hint="Digite um código do autenticador para remover este aparelho."
            />
            <FormResult state={state} />
            <SubmitButton busy={busy} variant="destructive" className="w-fit">
              Remover
            </SubmitButton>
          </FieldGroup>
        </form>
      </details>
    </li>
  );
}

function Devices({ devices, recent }: Pick<Props, "devices" | "recent">) {
  const [started, start, starting] = useActionState<EnrollState, FormData>(
    startDevice,
    null,
  );
  const [done, confirm, confirming] = useActionState<AuthState, FormData>(
    confirmDevice,
    null,
  );
  const device = started?.device;

  return (
    <Section
      id="autenticadores"
      title="Segunda etapa"
      description={
        devices.length === 0
          ? "Além da senha, peça um código do aplicativo autenticador do celular."
          : devices.length === 1
            ? "Ligada. Cadastre um segundo aparelho: se perder o único, você fica sem acesso à conta."
            : "Ligada, com aparelho de reserva."
      }
    >
      {devices.length > 0 ? (
        <ul aria-label="Aparelhos" className="flex flex-col gap-2">
          {devices.map((d) => (
            <RemoveDevice key={d.id} {...d} />
          ))}
        </ul>
      ) : null}
      {device ? (
        <form action={confirm}>
          <input type="hidden" name="id" value={device.id} />
          <FieldGroup>
            <p className="text-sm">
              Leia o QR code com o aplicativo autenticador. Ele só aparece
              agora.
            </p>
            {/* biome-ignore lint/performance/noImgElement: é um data: gerado na hora */}
            <img
              src={device.qrCode}
              alt="QR code para o aplicativo autenticador"
              width={176}
              height={176}
              className="rounded-lg bg-white p-2"
            />
            <p className="text-muted-foreground text-sm">
              Não dá para ler? Digite no aplicativo:{" "}
              <code
                translate="no"
                data-testid="totp-secret"
                className="break-all text-foreground"
              >
                {device.secret}
              </code>
            </p>
            <CodeField length={6} />
            <FormResult state={done} />
            <SubmitButton busy={confirming} className="w-fit">
              Confirmar aparelho
            </SubmitButton>
          </FieldGroup>
        </form>
      ) : !recent ? (
        <SignInAgain>
          Para cadastrar um aparelho, entre de novo na sua conta.
        </SignInAgain>
      ) : (
        <form action={start}>
          <FieldGroup>
            <TextField
              id="name"
              label="Nome do aparelho"
              placeholder="Meu celular…"
              autoComplete="off"
              maxLength={40}
            />
            <FormResult state={started} />
            <SubmitButton busy={starting} variant="outline" className="w-fit">
              Cadastrar aparelho
            </SubmitButton>
          </FieldGroup>
        </form>
      )}
    </Section>
  );
}

function Sessions() {
  const [state, action, busy] = useActionState<AuthState>(signOutOthers, null);
  const [all, everywhere, leaving] = useActionState<AuthState>(
    signOutEverywhere,
    null,
  );
  return (
    <Section
      id="sessoes"
      title="Sessões"
      description="Saia da conta em aparelhos que você não usa mais."
    >
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <SubmitButton busy={busy} variant="outline">
            Sair dos outros aparelhos
          </SubmitButton>
        </form>
        <form action={everywhere}>
          <SubmitButton busy={leaving} variant="ghost">
            Sair de todos
          </SubmitButton>
        </form>
      </div>
      <FormResult state={all ?? state} />
    </Section>
  );
}

function DeleteAccount({ siteKey }: { siteKey: string }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <Section
      id="excluir"
      title="Excluir conta"
      description="Apaga a conta, os mapas, as aulas e as perguntas. Não dá para desfazer."
    >
      <Deletion
        key={attempt}
        siteKey={siteKey}
        onRestart={() => setAttempt(attempt + 1)}
      />
    </Section>
  );
}

function Deletion({ siteKey, onRestart }: Restart & { siteKey: string }) {
  const [asked, ask, asking] = useActionState<DeleteState, FormData>(
    requestDeletion,
    null,
  );
  const [state, action, busy] = useActionState<AuthState, FormData>(
    deleteAccount,
    null,
  );
  return (
    <>
      {asked?.sent ? (
        <form action={action}>
          <FieldGroup>
            <CodeField
              length={8}
              id="deleteCode"
              name="code"
              hint="Mandamos um código para o seu e-mail."
            />
            <FormResult state={state} />
            <div className="flex flex-wrap gap-2">
              <SubmitButton busy={busy} variant="destructive">
                Excluir para sempre
              </SubmitButton>
              <Button
                type="button"
                size="lg"
                variant="ghost"
                onClick={onRestart}
              >
                Desistir ou pedir outro código
              </Button>
            </div>
          </FieldGroup>
        </form>
      ) : (
        <form action={ask} className="flex flex-col gap-3">
          <Captcha siteKey={siteKey} result={asked} />
          <FormResult state={asked?.error ? { error: asked.error } : null} />
          <SubmitButton busy={asking} variant="destructive" className="w-fit">
            Quero excluir minha conta
          </SubmitButton>
        </form>
      )}
    </>
  );
}

export function Security({
  email,
  hasPassword,
  google,
  devices,
  siteKey,
  recent,
}: Props) {
  return (
    <>
      <Password hasPassword={hasPassword} siteKey={siteKey} />
      {/* A chave limpa os formulários quando a troca ou o cadastro termina. */}
      <Email key={email} email={email} />
      <Google google={google} recent={recent} />
      <Devices
        key={devices.map((d) => d.id).join()}
        devices={devices}
        recent={recent}
      />
      <Sessions />
      <DeleteAccount siteKey={siteKey} />
    </>
  );
}
