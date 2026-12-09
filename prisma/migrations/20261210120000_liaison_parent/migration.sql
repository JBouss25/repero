-- Liaison parent-enfant par code : l'élève crée un code à usage unique (72 heures), le parent le saisit.
-- Seule l'empreinte SHA-256 du code est enregistrée. Peut être rejouée sans risque.
CREATE TABLE IF NOT EXISTS "link_codes" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "link_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "link_codes_code_hash_key" ON "link_codes" ("code_hash");
CREATE INDEX IF NOT EXISTS "link_codes_tenant_id_student_id_idx" ON "link_codes" ("tenant_id", "student_id");

CREATE TABLE IF NOT EXISTS "parent_links" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "parent_id" TEXT NOT NULL,
  "parent_email" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "parent_links_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "parent_links_parent_id_student_id_key" ON "parent_links" ("parent_id", "student_id");
CREATE INDEX IF NOT EXISTS "parent_links_tenant_id_student_id_idx" ON "parent_links" ("tenant_id", "student_id");

-- Même règle que la migration 20261201190000_rls_securite : RLS, aucun droit pour la clé publique de Supabase.
ALTER TABLE "link_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "parent_links" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.link_codes, public.parent_links FROM anon, authenticated';
  END IF;
END $$;
