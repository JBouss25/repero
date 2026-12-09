// Référentiel de compétences (feuille « Compétences » du modèle Excel) : lecture des lignes et contrôle des codes des items.
// Sans accès à la base.

export interface CompetenceImport { code: string; label: string; level: string | null; subject: string | null }

const txt = (v: unknown) => (v == null ? '' : String(v)).trim();
const premier = (row: Record<string, unknown>, cles: string[]) => cles.map((k) => txt(row[k])).find(Boolean) ?? '';

/** Code de compétence : lettres, chiffres, « - », « _ » et « . », sans espace (une faute de frappe créerait une autre compétence). */
export const CODE = /^[A-Za-z0-9._-]{1,64}$/;

/** Nom de la feuille du référentiel, quelle que soit la casse ou l'accent (« Compétences », « competences »). */
export function estFeuilleCompetences(nom: string): boolean {
  return nom.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase() === 'competences';
}

/** Lit une ligne de la feuille (en-têtes anglais ou français). */
export function lireCompetence(row: Record<string, unknown>): { competence: CompetenceImport } | { erreurs: string[] } {
  const e: string[] = [];
  const code = premier(row, ['competence_id', 'code']);
  const label = premier(row, ['label', 'intitule', 'intitulé']);
  const level = premier(row, ['level', 'niveau']) || null;
  const subject = premier(row, ['subject', 'matiere', 'matière']) || null;
  if (!code) e.push('competence_id (code) manquant');
  else if (!CODE.test(code)) e.push('competence_id : lettres, chiffres, « - », « _ » ou « . », sans espace (64 caractères au plus)');
  if (!label) e.push('label (intitulé) manquant');
  else if (label.length > 300) e.push('intitulé trop long (300 caractères au plus)');
  if (e.length) return { erreurs: e };
  return { competence: { code, label, level, subject } };
}

/**
 * Codes des items absents du référentiel (feuille du fichier + compétences déjà enregistrées pour le centre).
 * Sans référentiel, aucun contrôle : il reste facultatif. Propose le code voisin quand seule la casse diffère.
 */
export function verifierCodes(items: { competenceId: string; ligne: number }[], connus: Set<string>): { ligne: number; erreurs: string[] }[] {
  if (!connus.size) return [];
  const parCasse = new Map([...connus].map((c) => [c.toLowerCase(), c]));
  return items.filter((i) => !connus.has(i.competenceId)).map((i) => {
    const voisin = parCasse.get(i.competenceId.toLowerCase());
    return { ligne: i.ligne, erreurs: [`competence_id « ${i.competenceId} » absent de la feuille Compétences${voisin ? ` (vouliez-vous « ${voisin} » ?)` : ''}`] };
  });
}
