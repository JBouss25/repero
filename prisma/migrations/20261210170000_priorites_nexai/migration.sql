-- Compétences à consolider signalées par NexAI (oostudy.ma) : une ligne par élève (sub OoStudy) et par code de compétence.
-- Uniquement le code de compétence, la note sur 20 et une date d'expiration (14 jours). Peut être rejouée sans risque.
CREATE TABLE IF NOT EXISTS "nexai_priorites" (
  "id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "competence_id" TEXT NOT NULL,
  "score" DOUBLE PRECISION NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "nexai_priorites_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "nexai_priorites_student_id_competence_id_key" ON "nexai_priorites" ("student_id", "competence_id");
CREATE INDEX IF NOT EXISTS "nexai_priorites_student_id_expires_at_idx" ON "nexai_priorites" ("student_id", "expires_at");

-- Même règle que la migration 20261201190000_rls_securite : RLS, aucun droit pour la clé publique de Supabase.
ALTER TABLE "nexai_priorites" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.nexai_priorites FROM anon, authenticated';
  END IF;
END $$;
