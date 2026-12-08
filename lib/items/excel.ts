// Lecture d'un classeur du modèle d'import (feuille « Items », ou la première feuille).
import * as XLSX from 'xlsx';
import { lireLigne, type ItemImport } from './logic';

export const MAX_LIGNES = 5000;

export interface Analyse { lignes: number; items: ItemImport[]; erreurs: { ligne: number; erreurs: string[] }[] }

export function analyserClasseur(buf: ArrayBuffer | Uint8Array): Analyse {
  const wb = XLSX.read(buf, { type: 'array', cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: MAX_LIGNES + 2 });
  const nom = wb.SheetNames.find((n) => n.trim().toLowerCase() === 'items') ?? wb.SheetNames[0];
  if (!nom) return { lignes: 0, items: [], erreurs: [{ ligne: 1, erreurs: ['classeur vide'] }] };
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[nom], { defval: '', raw: true });
  const res: Analyse = { lignes: 0, items: [], erreurs: [] };
  rows.forEach((brut, i) => {
    // En-têtes normalisés (« Option A » → option_a) ; lignes entièrement vides ignorées.
    const row: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(brut)) row[k.trim().toLowerCase().replace(/\s+/g, '_')] = v;
    if (Object.values(row).every((v) => String(v ?? '').trim() === '')) return;
    res.lignes++;
    const r = lireLigne(row);
    if ('item' in r) res.items.push(r.item); else res.erreurs.push({ ligne: i + 2, erreurs: r.erreurs });
  });
  if (rows.length > MAX_LIGNES) res.erreurs.push({ ligne: MAX_LIGNES + 2, erreurs: [`${MAX_LIGNES} lignes au plus par fichier : découpez le classeur`] });
  return res;
}
