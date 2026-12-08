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
