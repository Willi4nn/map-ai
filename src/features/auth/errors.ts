import type { AuthError } from "@supabase/supabase-js";

export const UNAVAILABLE = "Não consegui falar com o servidor. Tente de novo.";
export const WRONG_CODE =
  "Código errado ou vencido. Confira, ou peça um código novo.";

const TEXT: Record<string, string> = {
  captcha_failed:
    "A verificação de segurança não terminou. Espere um instante e tente de novo.",
  weak_password: "Essa senha é fácil de adivinhar. Escolha outra.",
  same_password: "A senha nova precisa ser diferente da atual.",
  current_password_invalid: "A senha atual não está certa.",
  current_password_required:
    "Para trocar a senha por aqui, peça um código em “Esqueci a senha”.",
  // Sessão com mais de 24 horas: o Supabase quer uma entrada recente.
  reauthentication_needed:
    "Por segurança, saia da conta, entre de novo e repita a troca.",
  otp_expired: WRONG_CODE,
  mfa_verification_failed: WRONG_CODE,
  mfa_verification_rejected: WRONG_CODE,
  mfa_challenge_expired: WRONG_CODE,
  mfa_factor_name_conflict: "Você já tem um aparelho com esse nome.",
  too_many_enrolled_mfa_factors: "Você chegou ao limite de aparelhos.",
  over_email_send_rate_limit:
    "Acabei de mandar um e-mail. Espere um minuto para pedir outro.",
  over_request_rate_limit: "Muitas tentativas. Espere alguns minutos.",
};

/** Mensagem para a tela. No log vai só o código do erro. */
export function explain(event: string, error: AuthError): string {
  const text = TEXT[error.code ?? ""];
  if (!text) console.error(event, error.status, error.code ?? error.name);
  return text ?? UNAVAILABLE;
}
