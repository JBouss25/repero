import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { estFeuilleCompetences, lireCompetence, verifierCodes } from '../competences';
import { analyserClasseur } from '../excel';

describe('référentiel de compétences', () => {
  it('reconnaît la feuille quel que soit l’accent ou la casse', () => {
    expect(['Compétences', 'competences', ' COMPETENCES '].every(estFeuilleCompetences)).toBe(true);
    expect(estFeuilleCompetences('Items')).toBe(false);
  });
  it('lit une ligne (en-têtes anglais ou français) et refuse un code avec espace', () => {
    expect(lireCompetence({ competence_id: 'PC-1', label: 'Masse et poids', level: '1re Bac' }))
      .toEqual({ competence: { code: 'PC-1', label: 'Masse et poids', level: '1re Bac', subject: null } });
    expect(lireCompetence({ code: 'PC-2', intitule: 'Unités', matiere: 'PC' })).toEqual({ competence: { code: 'PC-2', label: 'Unités', level: null, subject: 'PC' } });
    expect('erreurs' in lireCompetence({ competence_id: 'PC 1', label: 'x' })).toBe(true);
    expect('erreurs' in lireCompetence({ competence_id: 'PC-1' })).toBe(true);
  });
  it('sans référentiel, aucun contrôle ; avec, un code inconnu est refusé et le voisin proposé', () => {
    const items = [{ competenceId: 'PC-1', ligne: 2 }, { competenceId: 'pc-2', ligne: 3 }, { competenceId: 'XX', ligne: 4 }];
    expect(verifierCodes(items, new Set())).toEqual([]);
    const e = verifierCodes(items, new Set(['PC-1', 'PC-2']));
    expect(e.map((x) => x.ligne)).toEqual([3, 4]);
    expect(e[0].erreurs[0]).toMatch(/vouliez-vous « PC-2 »/);
  });
});

describe('classeur avec feuille Compétences', () => {
  const classeur = (feuilles: Record<string, unknown[][]>) => {
    const wb = XLSX.utils.book_new();
    for (const [n, aoa] of Object.entries(feuilles)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n);
    return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  };
  it('lit le référentiel seul, sans le prendre pour la feuille des items', () => {
    const a = analyserClasseur(classeur({ 'Compétences': [['competence_id', 'label'], ['PC-1', 'Masse'], ['PC-1', 'Doublon']] }));
    expect(a.items).toEqual([]);
    expect(a.competences.map((c) => c.code)).toEqual(['PC-1']);
    expect(a.erreurs).toEqual([{ feuille: 'Compétences', ligne: 3, erreurs: ['code « PC-1 » déjà présent ligne 2'] }]);
  });
  it('le modèle publié contient un référentiel qui couvre tous ses items', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const a = analyserClasseur(readFileSync(path.resolve(__dirname, '../../../public/modele_import_repero.xlsx')));
    expect(a.erreurs).toEqual([]);
    expect(a.competences).toHaveLength(5);
    expect(verifierCodes(a.items.map((i, k) => ({ competenceId: i.competenceId, ligne: a.lignesItems[k] })), new Set(a.competences.map((c) => c.code)))).toEqual([]);
  });
});
