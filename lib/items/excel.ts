// Lecture d'un classeur du modèle d'import : feuille « Items » (ou la première autre que le référentiel)
// et feuille « Compétences », facultative.
import * as XLSX from 'xlsx';
import { lireLigne, type ItemImport } from './logic';
import { estFeuilleCompetences, lireCompetence, type CompetenceImport } from './competences';

export const MAX_LIGNES = 5000;

export interface ErreurLigne { feuille?: string; ligne: number; erreurs: string[] }
export interface Analyse {
  lignes: number; items: ItemImport[]; lignesItems: number[]; erreurs: ErreurLigne[];
  competences: CompetenceImport[];
}

type Lignes = { ligne: number; row: Record<string, unknown> }[];

function lire(ws: XLSX.WorkSheet): { lignes: Lignes; total: number } {
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
  const lignes: Lignes = [];
  rows.forEach((brut, i) => {
    // En-têtes normalisés (« Option A » → option_a) ; lignes entièrement vides ignorées.
    const row: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(brut)) row[k.trim().toLowerCase().replace(/\s+/g, '_')] = v;
    if (Object.values(row).every((v) => String(v ?? '').trim() === '')) return;
    lignes.push({ ligne: i + 2, row });
  });
  return { lignes, total: rows.length };
}

export function analyserClasseur(buf: ArrayBuffer | Uint8Array): Analyse {
  const wb = XLSX.read(buf, { type: 'array', cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: MAX_LIGNES + 2 });
  const res: Analyse = { lignes: 0, items: [], lignesItems: [], erreurs: [], competences: [] };
  const nomComp = wb.SheetNames.find(estFeuilleCompetences);
  const autres = wb.SheetNames.filter((n) => n !== nomComp && n.trim().toLowerCase() !== 'consignes');
  const nomItems = wb.SheetNames.find((n) => n.trim().toLowerCase() === 'items') ?? autres[0];
  if (!nomItems && !nomComp) return { ...res, erreurs: [{ ligne: 1, erreurs: ['classeur vide'] }] };

  if (nomComp) {
    const { lignes, total } = lire(wb.Sheets[nomComp]);
    const vus = new Map<string, number>();
    for (const { ligne, row } of lignes) {
      const r = lireCompetence(row);
      if (!('competence' in r)) { res.erreurs.push({ feuille: nomComp, ligne, erreurs: r.erreurs }); continue; }
      const deja = vus.get(r.competence.code);
      if (deja) { res.erreurs.push({ feuille: nomComp, ligne, erreurs: [`code « ${r.competence.code} » déjà présent ligne ${deja}`] }); continue; }
      vus.set(r.competence.code, ligne);
      res.competences.push(r.competence);
    }
    if (total > MAX_LIGNES) res.erreurs.push({ feuille: nomComp, ligne: MAX_LIGNES + 2, erreurs: [`${MAX_LIGNES} lignes au plus par feuille`] });
  }

  if (nomItems) {
    const { lignes, total } = lire(wb.Sheets[nomItems]);
    for (const { ligne, row } of lignes) {
      res.lignes++;
      const r = lireLigne(row);
      if ('item' in r) { res.items.push(r.item); res.lignesItems.push(ligne); } else res.erreurs.push({ ligne, erreurs: r.erreurs });
    }
    if (total > MAX_LIGNES) res.erreurs.push({ ligne: MAX_LIGNES + 2, erreurs: [`${MAX_LIGNES} lignes au plus par fichier : découpez le classeur`] });
  }
  return res;
}
