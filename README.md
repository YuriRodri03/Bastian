# Bastian — Centro de Comando Pessoal

Assistente executivo pessoal e hub de produtividade construído com **React + Vite + Tailwind CSS v4 + Zustand + Supabase + Gemini Live API**, com suporte a **PWA**, **Web Push** e comandos por voz em tempo real com biometria vocal.

## Módulos

- **Dashboard:** visão consolidada do dia, caixa, pendências, agenda e Pomodoro.
- **Financeiro:** lançamentos, parcelas, faturas, carteira de investimentos (aportes, rendimentos e resgates) e projeções.
- **Agenda:** calendário em grade horária, compromissos, inbox diário e quadro Kanban.
- **Treino & Saúde:** fichas de treino sincronizadas, histórico de treinos, peso, medidas, sono e check-in mental.
- **Bastian Live (IA por voz):** conversa bidirecional com a Gemini Live API via token efêmero, biometria vocal local, acesso às stores do app e pesquisa web em tempo real com visualização dinâmica (`BastianStage`).

## Scripts

```bash
npm install        # instala dependências
npm run dev        # inicia servidor de desenvolvimento
npm run lint       # roda oxlint
npm test           # executa testes unitários (Vitest)
npm run build      # gera build de produção
```

## Variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha os valores necessários:

```bash
cp .env.example .env.local
```

### Edge Functions (Supabase)

Configure os segredos antes de fazer o deploy das funções:

```bash
supabase secrets set GEMINI_API_KEY=sua-chave
supabase secrets set ALLOWED_ORIGIN=https://seu-app.vercel.app
supabase functions deploy gemini-live-token
supabase functions deploy web-search
```

### Notificações Push e Cron (`api/cron.js`)

- O agendamento em `vercel.json` roda às `10:00 UTC` (`07:00` em `America/Fortaleza`) como backup diário no plano Hobby da Vercel.
- Para ativar o **fechamento das 18h** e os **lembretes 30 minutos antes dos compromissos** gratuitamente a cada 15 min:
  1. Cadastre o mesmo `CRON_SECRET` da Vercel em **GitHub → Settings → Secrets and variables → Actions → New repository secret**.
  2. Aplique a migration [`supabase/migrations/20261230000100_notification_dedup.sql`](supabase/migrations/20261230000100_notification_dedup.sql) no SQL Editor do Supabase para habilitar deduplicação persistente (`notified_at` + `cron_dispatches`).
  3. O workflow [`.github/workflows/bastian-cron.yml`](.github/workflows/bastian-cron.yml) passa a disparar automaticamente a cada 15 minutos (e também pode ser testado manualmente em **Actions → Bastian Notifications Cron → Run workflow**).

## Estrutura principal

```text
api/
  cron.js                         # Serverless function de notificações agendadas
src/
  components/                     # UI global (Navbar, BarraComandoIA, BastianStage, Pomodoro)
  hooks/                          # Hooks derivados (useFinanceMetrics)
  pages/                          # Rotas lazy-loaded (Dashboard, Financeiro, Agenda, Treino, Login)
  services/
    bastian/                      # Módulos do assistente (helpers, webSources, executiveTools)
    audioManager.js               # Captura PCM, VAD e biometria vocal
    liveAiService.js              # Sessão WebSocket com Gemini Live + token efêmero
    pushService.js                # Registro, sincronização e remoção de Web Push
    webSearchService.js           # Cliente da Edge Function web-search
  store/                          # Estado global com Zustand + helpers de paginação
supabase/
  functions/
    gemini-live-token/            # Emissão de token efêmero autenticado
    web-search/                   # Busca web via Gemini Google Search grounding
```
