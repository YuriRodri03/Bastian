-- Deduplicação de notificações agendadas (api/cron.js)
-- 1. Marca compromissos já notificados (notified_at) e limpa automaticamente ao reagendar data/hora.
-- 2. Registra disparos de resumo matinal (07h) e fechamento noturno (18h) para tolerar jitter sem duplicar.

ALTER TABLE public.agenda_items
  ADD COLUMN IF NOT EXISTS notified_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS agenda_items_pending_reminder_idx
  ON public.agenda_items (date, time)
  WHERE is_completed = false AND notified_at IS NULL;

CREATE OR REPLACE FUNCTION public.reset_agenda_notified_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.date IS DISTINCT FROM OLD.date OR NEW.time IS DISTINCT FROM OLD.time THEN
    NEW.notified_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reset_agenda_notified_at ON public.agenda_items;

CREATE TRIGGER trg_reset_agenda_notified_at
  BEFORE UPDATE ON public.agenda_items
  FOR EACH ROW
  EXECUTE FUNCTION public.reset_agenda_notified_at();

CREATE TABLE IF NOT EXISTS public.cron_dispatches (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dispatch_key text NOT NULL,
  dispatched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, dispatch_key)
);

ALTER TABLE public.cron_dispatches ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'cron_dispatches'
      AND policyname = 'cron_dispatches_owner_read'
  ) THEN
    CREATE POLICY cron_dispatches_owner_read
      ON public.cron_dispatches
      FOR SELECT
      USING (auth.uid() = user_id);
  END IF;
END $$;
