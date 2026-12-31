-- supabase/migrations/20261231000400_user_preferences.sql
--
-- Tabela JSONB para sincronizar na nuvem preferências e módulos pessoais entre celular e PC:
-- orçamentos mensais, metas (caixinhas), hábitos diários, sessões de foco Pomodoro e cargas de treino.
-- Script 100% idempotente (pode ser rodado com segurança no SQL Editor do Supabase).

CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_preferences TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_preferences' AND policyname = 'user_preferences_select_own'
  ) THEN
    CREATE POLICY user_preferences_select_own
      ON public.user_preferences FOR SELECT
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_preferences' AND policyname = 'user_preferences_insert_own'
  ) THEN
    CREATE POLICY user_preferences_insert_own
      ON public.user_preferences FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_preferences' AND policyname = 'user_preferences_update_own'
  ) THEN
    CREATE POLICY user_preferences_update_own
      ON public.user_preferences FOR UPDATE
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_preferences' AND policyname = 'user_preferences_delete_own'
  ) THEN
    CREATE POLICY user_preferences_delete_own
      ON public.user_preferences FOR DELETE
      USING (auth.uid() = user_id);
  END IF;
END $$;

-- Adiciona à publicação Realtime do Supabase se ainda não estiver incluída
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'user_preferences'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.user_preferences;
    END IF;
  END IF;
END $$;
