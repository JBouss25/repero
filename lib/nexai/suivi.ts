// Étape 3 de la collaboration Repero → NexAI : le tableau de bord professeur de NexAI affiche, pour ses élèves, la
// routine Repero (active ou en pause), la maîtrise et, sur la fiche d'un élève, le détail par compétence.
// NexAI appelle POST /api/interne/suivi, signé comme /api/interne/nexai (HMAC de « date.corps »,
// REFERENTIEL_CLE_REPERO). NexAI ne demande que des élèves rattachés au professeur connecté.
// Aucun nom, aucune réponse d'élève : des états, des nombres et des intitulés de compétences.

export const PAUSE_JOURS = 3;
const JOUR = 86400_000;

export type Etat = 'inconnu' | 'jamais' | 'actif' | 'en_pause';
export type Resume = { etat: Etat; joursSansSeance: number | null; serie: number; maitriseMoyenne: number | null; acquises: number; suivies: number };
export type CompetenceSuivie = { code: string; label: string; maitrise: number; acquise: boolean; aConsolider: boolean };

/** État de la routine : « en pause » après 3 jours sans séance ; « inconnu » si l'élève n'a jamais ouvert Repero. */
export function etatRoutine(a: { lastActiveAt: Date | null } | null, suivies: number, maintenant = Date.now()): { etat: Etat; joursSansSeance: number | null } {
  if (!a && !suivies) return { etat: 'inconnu', joursSansSeance: null };
  if (!a?.lastActiveAt) return { etat: 'jamais', joursSansSeance: null };
  const jours = Math.max(0, Math.floor((maintenant - a.lastActiveAt.getTime()) / JOUR));
  return { etat: jours >= PAUSE_JOURS ? 'en_pause' : 'actif', joursSansSeance: jours };
}

/** Corps de la demande : 1 à 200 identifiants OoStudy ; le détail n'est servi que pour un seul élève. */
export function lireDemande(corps: unknown): { eleves: string[]; detail: boolean } | { raison: string } {
  const c = corps as { eleves?: unknown; detail?: unknown };
  if (!Array.isArray(c?.eleves) || !c.eleves.length || c.eleves.length > 200) return { raison: 'eleves' };
  const eleves = [...new Set(c.eleves)];
  if (!eleves.every((e) => typeof e === 'string' && /^[A-Za-z0-9_|.:-]{3,128}$/.test(e))) return { raison: 'eleve' };
  const detail = c.detail === true;
  if (detail && eleves.length !== 1) return { raison: 'detail' };
  return { eleves: eleves as string[], detail };
}
