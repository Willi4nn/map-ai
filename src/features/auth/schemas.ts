import { z } from "zod";

export const PASSWORD_MIN = 12;

export const emailSchema = z
  .string()
  .trim()
  .pipe(z.email("Digite um e-mail válido, como nome@exemplo.com."));

/** Senha nova. Na hora de entrar, vale a que a pessoa já tem. */
export const newPasswordSchema = z
  .string()
  .min(
    PASSWORD_MIN,
    `A senha precisa de pelo menos ${PASSWORD_MIN} caracteres.`,
  )
  // O bcrypt só olha os primeiros 72 bytes.
  .refine((text) => new TextEncoder().encode(text).length <= 72, {
    error: "A senha é longa demais.",
  });

const digits = (length: number) =>
  z
    .string()
    .transform((text) => text.replace(/\s/g, ""))
    .pipe(
      z.string().regex(new RegExp(`^\\d{${length}}$`), {
        error: `O código tem ${length} números.`,
      }),
    );
export const emailCodeSchema = digits(8);
export const appCodeSchema = digits(6);

/** O campo escondido que o Turnstile preenche. */
export const captchaSchema = z
  .string({ error: "Espere a verificação de segurança terminar." })
  .min(1, "Espere a verificação de segurança terminar.")
  .max(2048);

export const firstError = (error: z.ZodError) => error.issues[0].message;
