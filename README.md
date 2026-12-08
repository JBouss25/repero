# Repero — socle technique

Application Next.js 15 (App Router) authentifiee via OIDC aupres de l IdP OoStudy.

## Demarrage local

1. Copier .env.example vers .env.local et renseigner les valeurs.
2. npm install
3. npm run dev
4. Ouvrir http://localhost:3000

## Prerequis cote OoStudy

Enregistrer un client OIDC dans l IdP OoStudy :

| Champ | Valeur |
|---|---|
| Client ID | repero |
| Client Secret | (genere, secret) |
| Redirect URI | http://localhost:3000/api/auth/callback |
| Post Logout Redirect URI | http://localhost:3000/ |
| PKCE | requis (S256) |
| Scopes | openid profile email tenant |
| Claim custom | oostudy/tenant_id dans l ID Token (sinon tenant_id) |

## Controles de securite

- Aucun secret OoStudy en clair cote client.
- Cookie repero_session : HttpOnly, Secure (prod), SameSite=Lax.
- Cookie repero_oidc_pending : JWT signe HS256, TTL 10 min.
- Logout en POST uniquement (protection CSRF).
- Aucun import @oostudy/auth (integration exclusivement par OIDC).
## Banque d'items

- **Import** : page *Administration des items* (`/admin/items`, rôle `school_admin`). Elle importe dans le centre de la direction. On télécharge le modèle Excel (`public/modele_import_repero.xlsx`, avec une feuille « Consignes »), on le vérifie, puis on l'importe.
  - Rien n'est enregistré tant qu'une ligne est en erreur.
  - Une question déjà présente (même `competence_id`, même énoncé) est ignorée.
- **Bonne réponse** : elle est indiquée par la colonne `correct_option` (A, B, C…) et enregistrée en base (`distractors.is_correct`).
  - Les options sont mélangées à chaque présentation (sauf en vrai/faux).
  - Le navigateur ne reçoit jamais la bonne réponse : `/api/answer` reçoit le choix de l'élève et corrige côté serveur.
  - Format `numeric` : colonnes `numeric_answer` et `numeric_tolerance`.
- **Après la réponse** : l'élève voit la bonne réponse, le piège correspondant à son choix (`error_type_*`) et l'explication (`explanation`).
- **Items non corrigeables** : un item sans bonne réponse reconnue n'est jamais proposé en séance. La page d'administration les compte.
- **Base** : migration `prisma/migrations/20261208120000_items_contenu`, à exécuter dans Supabase (SQL Editor). Elle peut être rejouée sans risque.
  - Les items de l'ancien script marqués « Aucune (bonne réponse) » sont récupérés automatiquement.
