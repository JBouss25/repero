import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { analyserClasseur } from '../excel';

describe('modèle Excel publié (public/modele_import_repero.xlsx)', () => {
  it('se lit sans erreur, avec la bonne réponse de chaque exemple', () => {
    const a = analyserClasseur(readFileSync(path.resolve(__dirname, '../../../public/modele_import_repero.xlsx')));
    expect(a.erreurs).toEqual([]);
    expect(a.items.map((i) => (i.format === 'numeric' ? i.numericAnswer : i.options.find((o) => o.isCorrect)?.label)))
      .toEqual(['Newton', '5 m/s²', 29.4, 'Faux', 'Uniformément accéléré']);
  });
});

describe('modèle Excel publié : indices', () => {
  it('lit les colonnes hint_1 à hint_3, dans l’ordre', () => {
    const a = analyserClasseur(readFileSync(path.resolve(__dirname, '../../../public/modele_import_repero.xlsx')));
    expect(a.items.map((i) => i.hints.length)).toEqual([1, 2, 1, 1, 2]);
    expect(a.items[1].hints).toEqual(['Quelle loi relie force, masse et accélération ?', 'a = F / m']);
  });
});
