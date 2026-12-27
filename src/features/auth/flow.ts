import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { safeNext } from "@/lib/safe-next";
import { cookieOptions } from "@/lib/supabase/cookies";

// O que a pessoa está fazendo entre uma tela e outra. Fica em cookie para o
// e-mail e o destino não aparecerem na URL. Nada aqui dá acesso a nada.
const PENDING = "mapai_pending";
const NEXT = "mapai_next";
const options = { ...cookieOptions, maxAge: 15 * 60 };

const pendingSchema = z.object({
  email: z.email(),
  flow: z.enum(["signup", "recovery"]),
});
export type Pending = z.infer<typeof pendingSchema>;

export async function setPending(pending: Pending) {
  (await cookies()).set(PENDING, JSON.stringify(pending), options);
}

export async function getPending(): Promise<Pending | null> {
  const value = (await cookies()).get(PENDING)?.value;
  try {
    return pendingSchema.parse(JSON.parse(value ?? ""));
  } catch {
    return null;
  }
}

export async function clearPending() {
  (await cookies()).delete(PENDING);
}

/** Destino depois da volta do Google. */
export async function setNext(next: string) {
  (await cookies()).set(NEXT, safeNext(next), options);
}

export async function takeNext(): Promise<string> {
  const store = await cookies();
  const next = safeNext(store.get(NEXT)?.value);
  store.delete(NEXT);
  return next;
}
