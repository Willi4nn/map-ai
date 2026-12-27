import "server-only";
import { z } from "zod";

const isLocalDatabase = (url: string) =>
  ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);

// Chave de teste da Cloudflare: sempre aprova. Só vale fora de produção.
const TURNSTILE_TEST_KEY = "1x00000000000000000000AA";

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
    // Endereço do site, usado na volta do Google. Não vem do cabeçalho Host.
    APP_URL: z.url({ protocol: /^https?$/ }).optional(),
    TURNSTILE_SITE_KEY: z.string().min(1).optional(),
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
  )
  .refine((env) => env.APP_URL || env.NODE_ENV !== "production", {
    path: ["APP_URL"],
    error: "APP_URL é obrigatória em produção",
  })
  .refine((env) => env.TURNSTILE_SITE_KEY || env.NODE_ENV !== "production", {
    path: ["TURNSTILE_SITE_KEY"],
    error: "TURNSTILE_SITE_KEY é obrigatória em produção",
  })
  .transform((env) => ({
    ...env,
    // Só a origem: uma barra no fim quebraria o endereço de volta do Google.
    APP_URL: new URL(env.APP_URL ?? "http://localhost:3000").origin,
    TURNSTILE_SITE_KEY: env.TURNSTILE_SITE_KEY ?? TURNSTILE_TEST_KEY,
  }));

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
