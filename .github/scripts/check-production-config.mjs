// Barra a publicação se o bloco de produção de supabase/config.jsonc estiver incompleto.
// Sem ele, o config push mandaria localhost para o projeto de verdade.
import { readFileSync } from "node:fs";
import ts from "typescript";

const path = process.argv[2] ?? "supabase/config.jsonc";
const { config, error } = ts.parseConfigFileTextToJson(
  path,
  readFileSync(path, "utf8"),
);
const production = config?.remotes?.production;
const ref = process.env.PROJECT_REF;
const siteUrl = production?.auth?.site_url;
const redirects = production?.auth?.additional_redirect_urls;

/** Aceita só https em um domínio de verdade. */
function isPublic(value) {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  return (
    protocol === "https:" &&
    hostname.includes(".") &&
    !hostname.endsWith(".localhost") &&
    !/^[\d.]+$/.test(hostname)
  );
}

const problems = [];
if (error) problems.push("o arquivo não é um JSONC válido");
if (!ref || production?.project_id !== ref)
  problems.push("project_id não é o de SUPABASE_PROJECT_REF");
if (!isPublic(siteUrl)) problems.push("site_url precisa ser https e público");
else if (
  !Array.isArray(redirects) ||
  !redirects.every(isPublic) ||
  !redirects.includes(`${new URL(siteUrl).origin}/auth/callback`)
)
  problems.push(
    "additional_redirect_urls precisa ter só endereços públicos e incluir /auth/callback do site",
  );

if (problems.length > 0) {
  for (const problem of problems)
    console.log(
      `::error::remotes.production: ${problem}. Veja docs/operacao.md.`,
    );
  process.exit(1);
}
console.log("Configuração de produção conferida.");
