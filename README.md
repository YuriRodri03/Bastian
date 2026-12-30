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

- O agendamento em `vercel.json` roda às `10:00 UTC` (`07:00` em `America/Fortaleza`) para compatibilidade com o plano Hobby da Vercel.
- Caso use Vercel Pro ou um agendador externo (enviando `Authorization: Bearer $CRON_SECRET` a cada 15 minutos), o endpoint também dispara o fechamento das 18h e lembretes de compromissos 30 minutos antes.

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
