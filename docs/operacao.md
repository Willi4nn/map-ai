# Operação

Como publicar, voltar atrás, restaurar e trocar chaves. Nada de senha ou chave neste arquivo: o repositório é público.

## Publicar

1. Junte o PR na `main`, com a esteira verde. Isso ainda não publica nada: `vercel.json` desliga a publicação automática da `main`.
2. No GitHub, abra **Actions > Produção > Run workflow** e aprove.
3. O workflow migra o banco, envia a configuração do Supabase e pede a publicação à Vercel. Se um passo falhar, os seguintes não rodam. Não junte outro PR enquanto ele roda: se a `main` mudar, ele para e você roda de novo.
4. O workflow termina antes do build: confira na Vercel se a publicação ficou pronta e abra o site.

Entre a migração e o fim do build, o código antigo usa o banco novo. Por isso, toda migração precisa funcionar com a versão anterior: primeiro acrescente, publique, e só em outro PR remova o que sobrou.

## Voltar uma versão

1. Na Vercel, abra o projeto e use **Instant Rollback** para a publicação anterior.
2. O banco **não** volta junto. Se a migração causou o problema, escreva outra que o corrija; não edite a que já foi aplicada.
3. Depois de um rollback, publicação nova pode não ir para o domínio sozinha. Corrija, publique e promova a versão nova na Vercel.

## Restaurar o backup

Restaurar troca o banco inteiro: perde o que entrou depois do backup e deixa o app fora do ar. Treine antes, em um projeto que não seja o de produção.

1. No Supabase, abra **Database > Backups**, escolha o dia e restaure.
2. Redefina a senha do `mapai_app`, como abaixo: o backup não a guarda.
3. Entre no app, abra um mapa e confira que outra conta não o vê.
4. Compare as pastas de `drizzle/` com a tabela `drizzle.__drizzle_migrations`. Se faltar alguma, rode o workflow **Produção**.

## Senha do `mapai_app`

Em um banco novo, crie o papel antes, uma vez, com `supabase/mapai-app.sql`. Para definir ou trocar a senha:

1. Conecte com `psql` como `postgres`, no pooler em modo sessão (porta 5432), exigindo o certificado: `sslmode=verify-full` e `sslrootcert` com o arquivo baixado do painel.
2. Rode `\password mapai_app`. Ele pergunta a senha sem deixá-la no histórico.
3. Atualize `DATABASE_URL` na Vercel e publique de novo. Entre um passo e outro, o app fica sem banco.

## Trocar uma chave

Na Vercel, a variável nova só vale depois de publicar de novo. Quando der, crie a chave nova, publique, confira e só então apague a antiga.

- **Gemini** (`GOOGLE_GENERATIVE_AI_API_KEY`): crie no Google AI Studio e troque na Vercel.
- **Supabase publicável** (`SUPABASE_PUBLISHABLE_KEY`): crie no painel e troque na Vercel.
- **Senha do `postgres`** (`DATABASE_MIGRATION_URL`): redefina em **Database > Settings** e troque no environment `production` do GitHub.
- **Turnstile** (`TURNSTILE_SECRET_KEY`): gere na Cloudflare, troque no GitHub e rode **Produção**. A `TURNSTILE_SITE_KEY` só muda se você criar outro widget; nesse caso, troque também na Vercel.
- **Google** (`GOOGLE_CLIENT_SECRET`): crie outro segredo no mesmo cliente, troque no GitHub, rode **Produção** e apague o antigo.
- **Token do Supabase** (`SUPABASE_ACCESS_TOKEN`): use um token com escopo só neste projeto. As permissões aparecem em `pnpm supabase config push --help`.
- **Deploy hook** (`VERCEL_DEPLOY_HOOK`): quem tem o endereço consegue publicar. Revogue na Vercel, crie outro para a `main` e troque no GitHub.

Se uma chave vazou, a ordem se inverte: revogue primeiro, mesmo derrubando o app.

## Primeira vez

### GitHub

1. Em **Settings > Rules**, proteja a `main`: exigir PR, exigir o check `ci` (o `audit` só avisa), sem push forçado e sem exceção para administradores.
2. Em **Settings > Environments**, crie `production` com você como revisor e só a branch `main`.
3. Nesse environment, cadastre a variável `SUPABASE_PROJECT_REF` e os segredos `DATABASE_MIGRATION_URL`, `DATABASE_CA`, `SUPABASE_ACCESS_TOKEN`, `TURNSTILE_SECRET_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `VERCEL_DEPLOY_HOOK`.

`DATABASE_MIGRATION_URL` usa o pooler em modo sessão (porta 5432): a conexão direta é IPv6, que o GitHub Actions não oferece.

### Supabase

1. Crie dois projetos: Preview, só com dados falsos, e Produção, em São Paulo e no plano Pro.
2. Em cada um, rode `supabase/mapai-app.sql` e defina uma senha diferente. O workflow só migra Produção; o Preview é migrado à parte, com a URL dele.
3. Exija SSL, ligue a recusa de senhas vazadas, configure um SMTP próprio e resolva os alertas do Security Advisor.
4. Acrescente em `supabase/config.jsonc`, com os valores de verdade. Sem isso, o workflow para antes de mexer em qualquer coisa:

```jsonc
"remotes": {
  "production": {
    "project_id": "REFERENCIA_DO_PROJETO",
    "auth": {
      "site_url": "https://SEU_DOMINIO",
      "additional_redirect_urls": ["https://SEU_DOMINIO/auth/callback"]
    }
  }
}
```

### Vercel

1. Conecte o repositório e cadastre as variáveis de `.env.example`, marcadas como sensíveis, com valores **separados** para Preview e Produção. `DATABASE_MIGRATION_URL` não vai para a Vercel.
2. `DATABASE_URL` usa o `mapai_app` no pooler em modo transação (porta 6543).
3. Ligue a Deployment Protection no Preview.
4. No Firewall, crie uma regra de 20 requisições por minuto por IP que junte `/login`, `/signup`, `/verify` e `/forgot-password`. Use o operador **Starts with**: ele cobre também `/login/mfa` e `/forgot-password/new`. Na mesma regra, junte com **OR** as ações de `src/features/auth/actions.ts`, pelo parâmetro **Server Action Name**: o Next aceita a mesma ação enviada a outra página, e só o caminho não barraria isso.
5. Crie um Deploy Hook para a `main`.
6. Antes de cobrar de alguém, confira nos termos se o plano permite uso comercial.

### Google

Em **Audience**, passe o app de teste para produção e cadastre o endereço de retorno do projeto Supabase de produção.

## Alertas

Ainda não configurados. São quatro: erro acima do normal, muitas respostas 429, gasto diário com IA e pico de login errado. Registre só evento, id e tempo; nunca e-mail, tema, aula ou pergunta.

## Antes de abrir ao público

- [ ] Um PR com teste quebrado não entra na `main`
- [ ] O Preview não alcança o banco de produção
- [ ] A 21ª requisição a `/login` no mesmo minuto recebe 429, e a `/login/mfa` também
- [ ] Um backup foi restaurado, e o app voltou a conectar
- [ ] Um alerta de teste chegou no e-mail
- [ ] Nenhum aviso de CSP no console do Preview
