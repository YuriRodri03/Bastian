-- Baseline idempotente do schema ativo do Bastian (Supabase / PostgreSQL)
-- Pode ser aplicado em um banco novo ou usado como documentação versionada das tabelas e RLS.

-- =====================================================================
-- 1. Transações Financeiras (Financeiro)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description text NOT NULL,
  amount numeric(12, 2) NOT NULL DEFAULT 0,
  type text NOT NULL CHECK (type IN ('receita', 'despesa')),
  category text NOT NULL DEFAULT 'Outros',
  date date NOT NULL,
  status text NOT NULL DEFAULT 'pago' CHECK (status IN ('pago', 'pendente')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transactions_user_date_idx
  ON public.transactions (user_id, date DESC, id DESC);

-- =====================================================================
-- 2. Compromissos da Agenda
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.agenda_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  date date NOT NULL,
  time time NULL,
  end_time time NULL,
  category text NOT NULL DEFAULT 'evento',
  is_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS agenda_items_user_date_time_idx
  ON public.agenda_items (user_id, date ASC, time ASC);

-- =====================================================================
-- 3. Inbox de Tarefas Diárias
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.inbox_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  date date NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inbox_tasks_user_date_idx
  ON public.inbox_tasks (user_id, date DESC, created_at DESC);

-- =====================================================================
-- 4. Quadro Kanban
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.kanban_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'in-progress', 'done')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS kanban_tasks_user_created_idx
  ON public.kanban_tasks (user_id, created_at ASC);

-- =====================================================================
-- 5. Registros de Saúde, Treinos e Sincronização de Fichas
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.health_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  value numeric NULL,
  unit text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS health_logs_user_type_created_idx
  ON public.health_logs (user_id, type, created_at DESC);

-- =====================================================================
-- 6. Memória Recente do Bastian
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.bastian_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  texto text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bastian_memory_user_created_idx
  ON public.bastian_memory (user_id, created_at DESC);

-- =====================================================================
-- 7. Inscrições de Web Push (PWA)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  subscription jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_user_endpoint_key
  ON public.push_subscriptions (user_id, endpoint);

-- =====================================================================
-- 8. Row Level Security (isolamento estrito por auth.uid() = user_id)
-- =====================================================================
DO $$
DECLARE
  tbl text;
  policy_name text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'transactions',
    'agenda_items',
    'inbox_tasks',
    'kanban_tasks',
    'health_logs',
    'bastian_memory',
    'push_subscriptions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    policy_name := tbl || '_owner_all';
    IF NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = tbl
        AND policyname = policy_name
    ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
        policy_name,
        tbl
      );
    END IF;
  END LOOP;
END $$;
