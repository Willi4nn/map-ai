import { defineConfig } from "drizzle-kit";

if (!process.env.CI) process.loadEnvFile(".env.local");

const db = new URL(process.env.DATABASE_MIGRATION_URL ?? "");
const ca = process.env.DATABASE_CA;

// Sem certificado a conexão vai sem TLS: só aceita isso no banco local.
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(db.hostname);
if (!ca && !isLocal) {
  throw new Error("DATABASE_CA é obrigatória para banco que não é local");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  schemaFilter: ["public"],
  // Em campos separados porque o endereço sozinho não aceita o certificado.
  dbCredentials: {
    host: db.hostname,
    port: Number(db.port),
    user: decodeURIComponent(db.username),
    password: decodeURIComponent(db.password),
    database: db.pathname.slice(1),
    ssl: ca ? { ca, rejectUnauthorized: true } : false,
  },
});
