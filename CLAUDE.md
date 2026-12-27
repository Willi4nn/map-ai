@AGENTS.md

# MapAI

App de estudo. A pessoa digita um tema e a IA monta um mapa mental; cada galho pode ser aprofundado, virar aula, responder perguntas e gerar quiz, até ela dominar o assunto inteiro. O uso lembra o ChatGPT (lateral, campo central, resposta chegando aos poucos), com o mapa no lugar da conversa.

Vocabulário: mapa (`maps`), galho (`nodes`), raiz (galho sem pai), aula e quiz (`node_contents`; o tipo `examples` ainda não é usado), perguntas do galho (`node_messages`), cota de IA (`usage_windows`).

## Comandos

- `pnpm dev`: app em http://localhost:3000
- `pnpm check`: Biome, tipos e testes; precisa do Supabase local ligado
- `pnpm vitest run tests/rls.test.ts`: um arquivo de teste
- `pnpm test:e2e`: Playwright
- `pnpm supabase start`: Supabase local; precisa do Docker aberto. E-mails de teste em http://127.0.0.1:54324, e o Turnstile usa as chaves de teste da Cloudflare, que sempre aprovam
- `pnpm db:generate --name <nome>`: cria a migração a partir do esquema
- `pnpm db:migrate`: aplica no banco local. Produção vai migrar só pelo GitHub Actions, que ainda não existe: até lá, não migre produção

Uma tarefa está pronta quando `pnpm check` passa e a mudança foi vista funcionando no navegador (skill `next-dev-loop`). Mostre a saída dos dois.

## Onde fica cada coisa

- `src/app/(auth)`: login, cadastro, código e recuperação. `src/app/(app)`: tudo que exige sessão
- `src/app/api`: só respostas de IA que chegam aos poucos. O resto é Server Action
- `src/data`: única camada que fala com o banco; página, ação e rota chamam funções daqui
- `src/db`: esquema e `withUser()`. `drizzle/`: migrações; não edite uma que já foi aplicada
- `src/ai`: prompts e modelos. Trocar de modelo é mexer só em `src/ai/models.ts`
- `src/features/map`: posições (`layout.ts`), galho, mapa e leitura do streaming (`use-expand.ts`)
- `tests/`: testes com simulação ou banco. Teste de função pura fica ao lado do arquivo
- `src/lib/auth.ts`: `getUser()` para rotas; `requireUser()` para páginas e ações, que manda para `/login` ou `/login/mfa` quando falta algo

## Segurança

Estas regras protegem os dados das pessoas. Se uma delas atrapalhar a tarefa, pare e me avise em vez de contornar.

Acesso:

- Toda consulta roda dentro de `withUser(user, (tx) => ...)`. Não exporte `db` nem crie outro cliente. O erro `42501` quer dizer que faltou o `withUser`: corrija a chamada, não a permissão.
- Página, ação e rota conferem a pessoa de novo. `proxy.ts` é só a primeira barreira, `layout.tsx` não protege as páginas filhas e toda Server Action é um endereço público.
- No servidor, use `supabase.auth.getClaims()`. `getSession()` só lê o cookie, sem conferir a assinatura.
- O Supabase só existe no servidor: sem `createBrowserClient`, sem `NEXT_PUBLIC_SUPABASE_*` e sem chave `sb_secret_`.
- `user_metadata` pode ser editado pela própria pessoa. Não decida permissão por ele.
- Quem diz se falta a segunda etapa é `private.mfa_satisfied()`. `getAuthenticatorAssuranceLevel()` só com o token como argumento; sem ele, a resposta vem do cookie.

Entrada e saída:

- Valide com Zod o que vem de fora: formulário, parâmetro de rota, corpo da requisição e resposta da IA.
- Mande ao cliente só os campos que a tela usa. O gabarito do quiz não sai do servidor.
- SQL sempre parametrizado, com o `sql` do Drizzle. `sql.raw` só com texto fixo do código. Não use o `createDrizzle` da documentação do Drizzle: ele aceita injeção pelo nome da pessoa.
- Markdown da IA aparece com `Streamdown` de `streamdown/core` e `disallowedElements={["img"]}`. Não use `dangerouslySetInnerHTML`.
- Endereço de retorno que vem da URL passa por `safeNext()`.
- Login, cadastro e recuperação dão a mesma resposta, exista o e-mail ou não.

Segredos e registros:

- Variável nova entra em `src/env.ts` e, sem valor, em `.env.example`. `NEXT_PUBLIC_` só para o que pode ser público.
- Log leva evento, id e nome do erro. Fica de fora: e-mail, tema, pergunta, aula e token.
- Dependência nova: diga por que precisa e espere meu ok.

## Banco

O Drizzle 1.0 (rc) mudou muito. Confira a documentação da versão 1.0 antes de mexer no esquema.

- Tabela nova: `pgTable.withRLS`, `user_id` com `default auth.uid()`, `ownerOnly()`, `mfaRequired()`, chave estrangeira composta com `user_id`, `grant` em migração e teste de isolamento em `tests/rls.test.ts`.
- `defineRelations` no lugar de `relations()`; `drizzle-orm/zod` no lugar de `drizzle-zod`.
- Em migração `--custom`, separe cada comando com `--> statement-breakpoint`.
- Mostre o SQL gerado antes de migrar. Não use `drizzle-kit push` nem `supabase db push`.
- Transação curta: nada de IA nem de rede dentro do `withUser`.
- Apagar tabela ou coluna: pergunte antes.

## IA

- Ordem de toda geração: `getUser`, Zod, cota (`private.consume_quota`), geração fora da transação e gravação só com `finishReason` igual a `stop`. Siga o exemplo da rota `expand`.
- A IA escreve conteúdo. Id, pai, profundidade, posição e dono são definidos no servidor.
- Texto da pessoa vai em `prompt`, como JSON, e não em `instructions`. A IA não recebe segredo.
- Não ponha limite de tamanho no Zod da saída: a API não garante, e um texto longo derruba a geração inteira. Corte no servidor.
- Teste com `MockLanguageModelV4`, de `ai/test`. Não chame a API real em teste.

## Interface

- Textos da tela e comentários em português do Brasil. Nomes no código, tabelas e rotas em inglês.
- Componentes do shadcn (base Base UI) em `src/components/ui`. Cores só pelos tokens, como `bg-background`, nos temas claro e escuro.
- Copie o jeito de usar do ChatGPT, não a marca: sem nome, logo, ícone, texto ou fonte da OpenAI.
- "Novo mapa" fica sempre visível. Toda ação do mapa existe também na lista e funciona pelo teclado.
- Toda tela com dados trata vazio, carregando, erro com "Tentar de novo", cota esgotada e sem conexão. Ação de IA trata também mapa cheio e recusa da IA.
- React Flow 13, não 12: `changes.applyTo(nodes)`, `useNodesStore`, `forceColorMode`, `padding: "10%"`. A posição sai de `layoutMap()`, não do banco.

## Next.js

- Não ligue `cacheComponents` nem `partialPrefetching`: a CSP com nonce exige página dinâmica.
- A CSP fica em `src/proxy.ts`. Se mudar, explique o motivo e teste com `pnpm build && pnpm start`, sem aviso de CSP no console. Os dois exigem `APP_URL`, `TURNSTILE_SITE_KEY` e `DATABASE_CA`, e um banco com TLS: com o Supabase local não funcionam.
- Mantenha `drizzle-orm` em `serverExternalPackages`; sem isso o banco falha com `no transport`.

## Skills

| Antes de mexer em | Carregue |
| --- | --- |
| Esquema, migração, consulta | `supabase-postgres-best-practices` |
| Login, sessão, segunda etapa, RLS | `supabase` |
| Chamada de IA e streaming | não há skill: leia `node_modules/ai/docs` |
| Componente e formulário | `shadcn` e `vercel-react-best-practices` |
| Revisão de tela e acessibilidade | `web-design-guidelines` |
| Conferência no navegador | `next-dev-loop` |

As migrações saem do Drizzle, não do `supabase db pull` que a skill `supabase` sugere. Se a skill e este arquivo discordarem, siga este arquivo e me avise.

## Como trabalhar

- Mudança em login, banco, RLS ou CSP, ou em mais de três arquivos: mostre o plano antes.
- Defeito: primeiro um teste que falha, depois a correção.
- Teste de segurança só vale se falhar sem a proteção. Desligue no banco local, veja falhar e ligue de novo.
- Um assunto por branch e por PR, com commit no formato `feat: ...` ou `fix: ...`. Nada de push direto na `main`.
- Antes do PR, rode `/code-review`. Se tocou em login, banco ou IA, rode também `/security-review`.
- Os hooks já formatam a cada edição e conferem os tipos no fim. Não os desligue.
- Ao compactar a conversa, guarde os arquivos alterados, as decisões e o que falta testar.
- Se eu corrigir a mesma coisa duas vezes, proponha uma linha para este arquivo. Passou de 200 linhas, mova a seção para `.claude/rules/` com `paths`.
