-- Sécurité Supabase (Security Advisor : rls_disabled_in_public, sensitive_columns_exposed).
-- Repero n'accède à la base que par Prisma, côté serveur, avec le rôle propriétaire des tables : la RLS ne le gêne pas.
-- La clé publique de Supabase (rôles anon et authenticated) ne doit pouvoir lire ou modifier aucune table de Repero.
-- Toutes les tables du schéma public sont donc sous RLS, sans règle d'accès, et ces deux rôles n'y ont plus aucun droit.
-- Sans effet hors de Supabase (rôles absents) ; peut être rejouée sans risque.
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated';
    -- Tables créées plus tard par le propriétaire (migrations Prisma) : pas de droits par défaut pour ces deux rôles.
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated';
  END IF;
END $$;
