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
- **Indices** : colonnes facultatives `hint_1`, `hint_2`, `hint_3` (« hint » et « indice_1 … indice_3 » sont aussi acceptés), 1000 caractères au plus chacune.
  - L'élève les ouvre un par un, avant de répondre, avec le bouton « Voir un indice ». Leur texte n'est envoyé qu'à ce moment (`/api/items/{id}/hint?n=1`).
  - Chaque indice utilisé réduit de 15 % le gain de maîtrise de la réponse. Le serveur ne compte pas plus d'indices que l'item n'en a.
  - Base : migration `prisma/migrations/20261209150000_items_indices`, à exécuter dans Supabase **avant** le déploiement. Elle peut être rejouée sans risque.
- **Référentiel de compétences** (facultatif) : feuille « Compétences » du modèle (`competence_id`, `label`, `level`, `subject` ; en-têtes français acceptés). Elle peut être importée seule.
  - Les élèves et les parents voient l'intitulé de la compétence à la place du code.
  - Dès qu'un référentiel existe (dans le fichier ou déjà enregistré pour le centre), un item dont le code n'y figure pas est refusé ; le code voisin est proposé quand seule la casse diffère.
  - Réimporter une compétence met à jour son intitulé, son niveau et sa matière.
  - Base : migration `prisma/migrations/20261209160000_competences`, à exécuter dans Supabase **avant** le déploiement. Elle peut être rejouée sans risque.
- **Items non corrigeables** : un item sans bonne réponse reconnue n'est jamais proposé en séance. La page d'administration les compte.
- **Base** : migration `prisma/migrations/20261208120000_items_contenu`, à exécuter dans Supabase (SQL Editor). Elle peut être rejouée sans risque.
  - Les items de l'ancien script marqués « Aucune (bonne réponse) » sont récupérés automatiquement.

## Répétition espacée

- Chaque item vu par un élève a une **stabilité** S (en jours) : le délai au bout duquel sa probabilité de s'en souvenir retombe à la rétention visée, **85 %** (R(t) = 0,85^(t/S)). La révision est programmée à ce moment-là.
- Après une réponse, S est multipliée par 2,5 (juste et sûr), 1,6 (juste et hésitant), 0,7 (juste au hasard) ou 0,3 (fausse), entre 12 heures et 365 jours.
- **Révisions par séance** : 3 d'habitude ; quand le retard s'accumule, de quoi le rattraper en une semaine environ (retard ÷ 7), 8 au plus. Les plus anciennes passent d'abord.

## Items et figures dans Google Drive

Repero lit Google Drive **en lecture seule**, avec un compte de service Google. Les fichiers restent privés : on les partage uniquement avec l'adresse de ce compte.

1. **Google Cloud Console** (une seule fois) :
   - créer un projet et activer l'API **Google Drive** ;
   - créer un **compte de service** (IAM > Comptes de service), puis une **clé JSON** ;
   - aucun rôle n'est nécessaire.
2. **Vercel** (projet Repero) :
   - `GOOGLE_SA_EMAIL` = `client_email` du JSON ;
   - `GOOGLE_SA_PRIVATE_KEY` = `private_key` du JSON (la clé PEM complète, avec les `\n`).
3. **Google Drive** : partager le classeur des items (Google Sheets, ou `.xlsx` déposé dans Drive) et le dossier des figures avec l'adresse du compte de service, en **Lecteur**.
4. **Administration des items > Depuis Google Drive** : coller le lien du classeur, vérifier, puis importer. Le classeur peut faire jusqu'à 10 Mo ; depuis l'ordinateur, la limite est de 4 Mo.

**Figures** : la colonne `image_url` accepte le lien Google Drive de l'image, collé tel quel, ou `drive:ID`.
- Formats acceptés : PNG, JPEG, WebP ou GIF, 5 Mo au plus. Le SVG est refusé.
- Repero sert l'image par `/api/items/{id}/image`, seulement aux comptes connectés du centre de l'item. Le navigateur la garde un jour en cache.

## E-mails

- **Rapport hebdomadaire** (`/api/cron/weekly-parent-report`, lundi 9 h UTC) : un e-mail par parent relié à l'élève (assiduité, trois compétences les plus avancées avec leur intitulé, alertes, lien vers le rapport). Sans parent relié, rien n'est envoyé. La variable `TEST_PARENT_EMAIL` n'est plus utilisée.
- **Rappel quotidien** : coupé (retiré de `vercel.json`). À rétablir seulement avec le consentement des élèves et un lien de désinscription.

## Liaison parent-enfant

1. L'élève ouvre **Rapports** et clique « Créer un code » : un code `XXXX-XXXX` (8 caractères sans 0/O/1/I/L), valable 72 h, à usage unique. Créer un nouveau code annule le précédent.
2. Le parent, connecté avec un compte OoStudy de rôle `parent`, saisit le code sur sa page **Rapports**. Il voit ensuite le rapport de l'enfant et reçoit le résumé du lundi à son adresse.
3. L'élève voit ses parents reliés (adresse masquée) et peut en retirer un ; le parent peut « ne plus suivre ». Quatre parents au plus par élève.

Seule l'empreinte SHA-256 du code est stockée (table `link_codes`) ; les liens sont dans `parent_links`. RLS activé, aucun accès `anon`/`authenticated`.

## Élèves et centres

Repero n'a pas d'inscription propre : l'élève se connecte avec son compte OoStudy, et Repero le place dans l'espace de son centre (`oostudy/tenant_id` du jeton). Pour rejoindre un centre, l'élève saisit le **code du centre** (créé par la direction) dans « Mon compte » sur auth.oostudy.ma, puis se reconnecte à Repero.

Un élève inscrit dans aucun centre reçoit un espace personnel (`p_…`) : Repero lui affiche un bandeau qui explique la marche à suivre.

## Référentiel commun avec NexAI

Chaque compétence de NexAI (oostudy.ma) a un **code** stable, par exemple `MATHS-LYC-FACTORISATION`. Dans **Administration des items**, le bouton « Synchroniser le référentiel NexAI » ajoute ces compétences au référentiel du centre (rien n'est supprimé). Les items Repero utilisent alors ces codes dans `competence_id` : la même compétence porte le même code sur les deux plateformes.

- Variables Vercel : `REFERENTIEL_CLE_REPERO` (32 caractères au moins, **même valeur** sur oostudy.ma) ; `NEXAI_URL` facultative (par défaut `https://www.oostudy.ma`).
- Échange serveur à serveur (`GET /api/interne/referentiel` sur oostudy.ma) : uniquement code, intitulé, niveau et matière. Aucune donnée d'élève.

### Compétences à consolider signalées par NexAI

Quand un professeur corrige dans NexAI un exercice en notant des compétences, NexAI envoie à Repero (`POST /api/interne/nexai`, signé avec `REFERENTIEL_CLE_REPERO`) l'identifiant OoStudy de l'élève et, pour chaque compétence au code commun, la note sur 20. Aucun nom, aucune copie, aucun commentaire.

- Note **< 12/20** : la compétence passe en tête de la phase « compétence à renforcer » de la routine (libellé « À consolider après la classe ») pendant **14 jours**, si le centre a des items pour elle.
- Note **≥ 12/20** : la priorité est levée.
- Table `nexai_priorites` (migration `20261210170000_priorites_nexai`, RLS, aucun accès `anon`/`authenticated`).

### Suivi de la routine pour les professeurs NexAI

Le tableau de bord professeur de NexAI interroge Repero (`POST /api/interne/suivi`, signé avec `REFERENTIEL_CLE_REPERO`, en-têtes `x-nexai-date` et `x-nexai-signature`, valable 5 minutes) avec la liste des identifiants OoStudy de **ses** élèves (200 au plus). NexAI vérifie le lien professeur–élève avant l'appel.

- Pour chaque élève : état de la routine (`jamais`, `actif`, `en_pause` après **3 jours** sans séance), jours sans séance, série en cours, maîtrise moyenne (0–100) et nombre de compétences acquises.
- Pour un seul élève (fiche élève) : jusqu'à 30 compétences avec leur maîtrise et l'indication « à consolider (signalé par NexAI) ».
- Aucun nom ni réponse d'élève n'est renvoyé. Aucune table nouvelle.

## Étincelles envoyées à oostudy.ma (vers Carnet)

Repero signale à oostudy.ma un fait important sur la routine d'un élève ; Carnet l'affiche à la direction et aux parents, **seulement si l'accord a été donné dans Carnet** (sinon oostudy.ma n'enregistre rien). Protocole : `docs/etincelles.md` du dépôt oostudy-ma. Code : `lib/etincelles/repero.ts`, tâche quotidienne `app/api/cron/etincelles` (`vercel.json`).

- **Risque de décrochage** : routine interrompue depuis 7 à 30 jours, après au moins 3 jours d'affilée. Au plus une fois par semaine.
- **Progrès** : série de 7, 14, 30, 60 ou 100 jours atteinte.
- **Identité** : seulement l'empreinte `HMAC-SHA256(ETINCELLE_EMPREINTE, sub)`. Jamais de nom, de note ni de réponse.
- **Variables Vercel (projet Repero)** : `ETINCELLE_SECRET_REPERO` (même valeur que dans le projet oostudy-ma), `ETINCELLE_EMPREINTE` (même valeur que dans Carnet et ooGlish), `CRON_SECRET` (déjà utilisée). Sans elles, rien n'est envoyé.
