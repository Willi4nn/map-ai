import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/features/auth/auth-form";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getUser()) redirect("/");
  const { cadastro } = await searchParams;

  return (
    <AuthForm
      mode="login"
      notice={
        cadastro === "ok"
          ? "Cadastro recebido. Entre com seu e-mail e senha."
          : undefined
      }
    />
  );
}
