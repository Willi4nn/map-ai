# MapAI

Transforma tópicos em mapas de estudo interativos com aulas, quizzes e expansão contínua guiada por IA.

---

## Requisitos

- Node.js 24+
- pnpm 11+
- Docker (para o Supabase local)

---

## Como Rodar

### 1. Instale as dependências
```bash
pnpm install
```

### 2. Inicie o Supabase local
```bash
pnpm supabase start
```

### 3. Configure as variáveis de ambiente
Copie o template e preencha com as credenciais locais e sua chave do Gemini:
```bash
cp .env.example .env.local
```

Campos essenciais no `.env.local`:
```env
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_PUBLISHABLE_KEY=<anon-key-do-terminal>
DATABASE_URL=postgresql://mapai_app:mapai_local@127.0.0.1:54322/postgres
DATABASE_MIGRATION_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
GOOGLE_GENERATIVE_AI_API_KEY=<sua-chave-do-gemini>
```

### 4. Prepare o banco e execute as migrações
```bash
# Cria a role restrita da aplicação (com senha 'mapai_local')
pnpm supabase db execute --file supabase/mapai-app.sql
pnpm supabase db execute --command "ALTER ROLE mapai_app WITH PASSWORD 'mapai_local';"

# Executa as migrações
pnpm db:migrate
```

### 5. Inicie a aplicação
```bash
pnpm dev
```
Abra [http://localhost:3000](http://localhost:3000).

- **E-mails locais (confirmação/recuperação):** [http://127.0.0.1:54324](http://127.0.0.1:54324)
- **Painel do Supabase:** [http://127.0.0.1:54323](http://127.0.0.1:54323)

---

## Comandos Úteis

```bash
pnpm dev         # Inicia o servidor de desenvolvimento
pnpm check       # Executa linter (Biome), typecheck e testes
pnpm test        # Roda a suíte de testes unitários e RLS
pnpm test:e2e    # Roda os testes end-to-end (Playwright)
pnpm db:generate # Cria migrações após alterar src/db/schema.ts
pnpm db:migrate  # Aplica migrações pendentes no banco
```

---

## Estrutura Rápida

- `src/app`: Páginas públicas, autenticadas e rotas de streaming da IA.
- `src/ai`: Modelos Gemini, prompts e estratégias de fallback.
- `src/features/map`: Visualização do grafo (XYFlow), streaming e nós.
- `src/db`: Schema Drizzle e políticas de segurança RLS.
- `src/data`: Queries e mutations do banco de dados.
- `tests/`: Testes unitários, de segurança RLS e de integração.
