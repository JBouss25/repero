-- Référentiel de compétences du centre (feuille « Compétences » du modèle Excel, facultative).
-- Sert à afficher l'intitulé des compétences et, dès qu'il existe, à refuser à l'import un code d'item inconnu.
-- Peut être rejouée sans risque.
CREATE TABLE IF NOT EXISTS "competences" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "level" TEXT,
  "subject" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "competences_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "competences_tenant_id_code_key" ON "competences" ("tenant_id", "code");

-- Même règle que la migration 20261201190000_rls_securite : RLS, aucun droit pour la clé publique de Supabase.
ALTER TABLE "competences" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.competences FROM anon, authenticated';
  END IF;
END $$;
