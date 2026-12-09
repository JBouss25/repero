-- Indices des items (colonnes hint_1 à hint_3 du modèle Excel), montrés à l'élève un par un, à sa demande.
-- Chaque indice utilisé réduit le gain de maîtrise de la réponse. Peut être rejouée sans risque.
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "hints" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
