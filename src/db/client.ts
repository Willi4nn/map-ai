import "server-only";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres";
import { env } from "@/env";

// Não exporte `db`: a única porta para o banco é o withUser.
const db = drizzle({
  connection: {
    url: env.DATABASE_URL,
    max: 1,
    ssl: env.DATABASE_CA
      ? { ca: env.DATABASE_CA, rejectUnauthorized: true }
      : false,
  },
});

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Session = { sub: string; aal: string };

/** Roda `run` como o usuário logado, com o RLS valendo. Mantenha curto: nada de IA aqui dentro. */
export function withUser<T>(
  session: Session,
  run: (tx: Tx) => Promise<T>,
): Promise<T> {
  const { sub, aal } = session;
  const claims = JSON.stringify({ sub, aal, role: "authenticated" });

  return db.transaction(async (tx) => {
    await tx.execute(sql`
      select set_config('request.jwt.claims', ${claims}, true),
             set_config('role', 'authenticated', true)`);
    return run(tx);
  });
}
