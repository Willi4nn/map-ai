# MapAI

App de estudo: a pessoa digita um tema e a IA monta um mapa mental, com aula, perguntas e quiz em cada galho.

## Rodar no computador

Precisa de Node 24, pnpm e Docker aberto.

1. `pnpm install`
2. `pnpm supabase start`
3. Copie `.env.example` para `.env.local` e preencha
4. `pnpm db:migrate`
5. `pnpm dev` e abra http://localhost:3000

Os e-mails de teste chegam em http://127.0.0.1:54324.

## Conferir

- `pnpm check`: formatação, tipos e testes, com o Supabase local ligado
- `pnpm test:e2e`: testes no navegador

As regras do projeto estão em [CLAUDE.md](CLAUDE.md).
