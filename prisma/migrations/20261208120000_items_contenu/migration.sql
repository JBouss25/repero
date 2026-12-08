-- Contenu des items : bonne réponse enregistrée en base (vérifiée par le serveur), ordre des options,
-- image facultative, réponse numérique et explication affichée après la réponse.
-- Peut être rejouée sans risque.
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "image_url" TEXT;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "explanation" TEXT;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "numeric_answer" DOUBLE PRECISION;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "numeric_tolerance" DOUBLE PRECISION;
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "distractors" ADD COLUMN IF NOT EXISTS "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "distractors" ADD COLUMN IF NOT EXISTS "is_correct" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "distractors_item_id_idx" ON "distractors" ("item_id");

-- Items déjà importés par l'ancien script (bonne réponse non enregistrée) : le modèle Excel marquait
-- la bonne option par le type d'erreur « Aucune (bonne réponse) ». Les items sans bonne réponse
-- reconnue ne sont plus proposés aux élèves tant qu'ils ne sont pas réimportés.
UPDATE "distractors" SET "is_correct" = true
WHERE NOT "is_correct" AND "error_type" ILIKE '%bonne r_ponse%'
  AND "item_id" IN (SELECT "item_id" FROM "distractors" GROUP BY "item_id" HAVING count(*) FILTER (WHERE "error_type" ILIKE '%bonne r_ponse%') = 1);

-- Nouvelles tables éventuelles : même règle que la migration 20261201190000_rls_securite (RLS, aucun droit public).
ALTER TABLE "items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "distractors" ENABLE ROW LEVEL SECURITY;
