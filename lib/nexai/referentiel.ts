// Référentiel commun des compétences, servi par NexAI (oostudy.ma, /api/interne/referentiel).
// Les codes de NexAI deviennent les competence_id de Repero : un même code désigne la même compétence sur les deux
// plateformes (étape préalable aux échanges NexAI ↔ Repero). Clé partagée : REFERENTIEL_CLE_REPERO (32 caractères
// au moins, même valeur dans les deux projets Vercel). Aucune donnée d'élève n'est échangée ici.
import { CODE, type CompetenceImport } from '@/lib/items/competences';

export const NEXAI_URL = () => (process.env.NEXAI_URL || 'https://www.oostudy.ma').replace(/\/$/, '');
export function cleReferentiel(): string | null {
  const v = (process.env.REFERENTIEL_CLE_REPERO || '').trim();
  return v.length >= 32 ? v : null;
}

export class ReferentielErreur extends Error {}

/** Valide la réponse de NexAI ; ignore les lignes mal formées (sans jamais les enregistrer). */
export function lireReferentiel(corps: unknown): { competences: CompetenceImport[]; ignorees: number } {
  const liste = (corps as { competences?: unknown })?.competences;
  if (!Array.isArray(liste)) throw new ReferentielErreur('Réponse de NexAI illisible.');
  const competences: CompetenceImport[] = [];
  const vus = new Set<string>();
  let ignorees = 0;
  for (const x of liste.slice(0, 5000)) {
    const c = x as Record<string, unknown>;
    const code = typeof c.code === 'string' ? c.code.trim() : '';
    const label = typeof c.label === 'string' ? c.label.trim() : '';
    const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null);
    if (!CODE.test(code) || !label || label.length > 300 || vus.has(code)) { ignorees++; continue; }
    vus.add(code);
    competences.push({ code, label, level: txt(c.level), subject: txt(c.subject) });
  }
  return { competences, ignorees };
}

export async function chargerReferentiel(): Promise<{ competences: CompetenceImport[]; ignorees: number }> {
  const cle = cleReferentiel();
  if (!cle) throw new ReferentielErreur('Liaison NexAI non configurée : ajoutez REFERENTIEL_CLE_REPERO dans Vercel (même valeur que sur oostudy.ma).');
  let r: Response;
  try {
    r = await fetch(`${NEXAI_URL()}/api/interne/referentiel`, { headers: { Authorization: `Bearer ${cle}` }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  } catch {
    throw new ReferentielErreur('NexAI ne répond pas. Réessayez dans quelques minutes.');
  }
  if (r.status === 401) throw new ReferentielErreur('NexAI refuse la clé : REFERENTIEL_CLE_REPERO doit être identique dans Repero et sur oostudy.ma.');
  if (r.status === 503) throw new ReferentielErreur('Liaison non configurée côté NexAI : ajoutez REFERENTIEL_CLE_REPERO sur oostudy.ma.');
  if (!r.ok) throw new ReferentielErreur(`NexAI a répondu ${r.status}. Réessayez plus tard.`);
  return lireReferentiel(await r.json().catch(() => null));
}
