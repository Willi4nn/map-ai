import "server-only";
import { z } from "zod";

const isLocalDatabase = (url: string) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);

const schema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    SUPABASE_URL: z.url({ protocol: /^https?$/ }),
    SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    // Certificado (PEM) usado para validar o TLS do banco.
    DATABASE_CA: z.string().min(1).optional(),
    GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  })
  // Sem certificado a conexão vai sem TLS: só aceita isso no banco local.
  .refine(
    (env) =>
      env.DATABASE_CA ||
      (env.NODE_ENV !== "production" && isLocalDatabase(env.DATABASE_URL)),
    {
      path: ["DATABASE_CA"],
      error: "DATABASE_CA é obrigatória em produção e em banco que não é local",
    },
  );

// No .env, "CHAVE=" chega como texto vazio: trata como ausente.
const parsed = schema.safeParse(
  Object.fromEntries(
    Object.entries(process.env).filter(([, value]) => value !== ""),
  ),
);

if (!parsed.success) {
  // Mostra só o nome da variável e o motivo, nunca o valor.
  throw new Error(
    `Variáveis de ambiente inválidas:\n${z.prettifyError(parsed.error)}`,
  );
}

export const env = parsed.data;
