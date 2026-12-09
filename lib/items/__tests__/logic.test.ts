import { describe, it, expect } from 'vitest';
import { contenu, corriger, estJouable, lireLigne, lireNombre, melanger, type ItemRow } from '../logic';

const qcm: ItemRow = {
  id: 'i1', label: "Quelle est l'unité de la force ?", format: 'qcm', imageUrl: null, explanation: 'F = m·a : newton.',
  numericAnswer: null, numericTolerance: null,
  distractors: [
    { id: 'd1', label: 'Newton', errorType: 'Aucune (bonne réponse)', position: 0, isCorrect: true },
    { id: 'd2', label: 'Joule', errorType: 'Confusion force/énergie', position: 1, isCorrect: false },
    { id: 'd3', label: 'Watt', errorType: 'Confusion force/puissance', position: 2, isCorrect: false },
    { id: 'd4', label: 'Pascal', errorType: 'Confusion force/pression', position: 3, isCorrect: false },
  ],
};

describe('contenu présenté à l’élève', () => {
  it('ne révèle ni la bonne réponse ni les types d’erreur', () => {
    const c = contenu(qcm);
    expect(c.label).toBe(qcm.label);
    expect(c.options).toHaveLength(4);
    const json = JSON.stringify(c);
    expect(json).not.toMatch(/isCorrect|errorType|Confusion|explanation/);
  });
  it('mélange les options (la bonne n’est pas toujours la première)', () => {
    const premieres = new Set<string>();
    let s = 1; const alea = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) premieres.add(contenu(qcm, alea).options[0].id);
    expect(premieres.size).toBeGreaterThan(1);
  });
  it('garde l’ordre Vrai / Faux', () => {
    const tf: ItemRow = { ...qcm, format: 'true_false', distractors: [
      { id: 'v', label: 'Vrai', errorType: '', position: 0, isCorrect: false }, { id: 'f', label: 'Faux', errorType: '', position: 1, isCorrect: true }] };
    expect(contenu(tf, () => 0).options.map((o) => o.label)).toEqual(['Vrai', 'Faux']);
  });
  it('melanger garde les éléments', () => { expect(melanger([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]); });
});

describe('correction côté serveur', () => {
  it('juge la bonne option, quelle que soit sa position', () => {
    expect(corriger(qcm, { optionId: 'd1' }).correct).toBe(true);
    const v = corriger(qcm, { optionId: 'd2' });
    expect(v.correct).toBe(false);
    expect(v.correctOptionId).toBe('d1');
    expect(v.correctLabel).toBe('Newton');
    expect(v.chosenErrorType).toBe('Confusion force/énergie');
    expect(v.explanation).toBe('F = m·a : newton.');
  });
  it('refuse une option inconnue ou absente', () => {
    expect(corriger(qcm, { optionId: 'autre' }).correct).toBe(false);
    expect(corriger(qcm, {}).correct).toBe(false);
  });
  it('corrige une réponse numérique avec tolérance et virgule', () => {
    const num: ItemRow = { ...qcm, format: 'numeric', distractors: [], numericAnswer: 9.81, numericTolerance: 0.05 };
    expect(corriger(num, { value: '9,8' }).correct).toBe(true);
    expect(corriger(num, { value: '9.7' }).correct).toBe(false);
    expect(corriger(num, { value: 'abc' }).correct).toBe(false);
    expect(corriger({ ...num, numericTolerance: null, numericAnswer: 5 }, { value: 5 }).correct).toBe(true);
  });
  it('estJouable : une seule bonne réponse, ou une réponse numérique', () => {
    expect(estJouable(qcm)).toBe(true);
    expect(estJouable({ ...qcm, distractors: qcm.distractors.map((d) => ({ ...d, isCorrect: false })) })).toBe(false);
    expect(estJouable({ ...qcm, distractors: qcm.distractors.map((d) => ({ ...d, isCorrect: true })) })).toBe(false);
    expect(estJouable({ format: 'numeric', numericAnswer: null, distractors: [] })).toBe(false);
    expect(estJouable({ format: 'numeric', numericAnswer: 0, distractors: [] })).toBe(true);
  });
  it('lireNombre', () => {
    expect(lireNombre('1 000,5')).toBe(1000.5);
    expect(lireNombre('-3e2')).toBe(-300);
    expect(lireNombre('')).toBeNull();
    expect(lireNombre('12abc')).toBeNull();
  });
});

describe('lecture du modèle Excel', () => {
  const base = { competence_id: 'PC-1B-MEC-03', chapter: 'Mécanique', level: '1re Bac', bloom: 'apply', difficulty: 3, curriculum: 'marocain',
    target_time_s: 60, format: 'qcm', phases: 'warmup,core', label: "Quelle est l'unité de la force ?",
    option_a: 'Joule', option_b: 'Newton', option_c: 'Watt', option_d: 'Pascal', correct_option: 'B',
    error_type_a: 'Confusion force/énergie', error_type_b: 'Aucune (bonne réponse)', error_type_c: 'x', error_type_d: 'y' };
  it('lit la bonne option indiquée (pas forcément A)', () => {
    const r = lireLigne(base);
    if (!('item' in r)) throw new Error(JSON.stringify(r));
    expect(r.item.options.find((o) => o.isCorrect)?.label).toBe('Newton');
    expect(r.item.phases).toEqual(['warmup', 'core']);
  });
  it('signale les erreurs ligne par ligne', () => {
    const r = lireLigne({ ...base, correct_option: '', bloom: 'xx', difficulty: 9, image_url: 'http://x' });
    expect('erreurs' in r && r.erreurs.length).toBe(4);
  });
  it('format numeric : réponse obligatoire', () => {
    expect('erreurs' in lireLigne({ ...base, format: 'numeric' })).toBe(true);
    const r = lireLigne({ ...base, format: 'numeric', numeric_answer: '2,5', numeric_tolerance: '0,1' });
    expect('item' in r && r.item.numericAnswer).toBe(2.5);
  });
  it('accepte une image Google Drive ou https', () => {
    expect('item' in lireLigne({ ...base, image_url: 'drive:1AbCdEfGhIjKlMnOp' })).toBe(true);
    expect('item' in lireLigne({ ...base, image_url: 'https://exemple.ma/fig.png' })).toBe(true);
  });
  it('indices : hint_1 à hint_3 dans l’ordre, cases vides ignorées, en-têtes « hint » et « indice_N » acceptés', () => {
    const lire = (x: Record<string, unknown>) => { const r = lireLigne({ ...base, ...x }); if (!('item' in r)) throw new Error(JSON.stringify(r)); return r.item.hints; };
    expect(lire({})).toEqual([]);
    expect(lire({ hint_1: ' Unité ? ', hint_2: '', hint_3: 'N' })).toEqual(['Unité ?', 'N']);
    expect(lire({ hint: 'a', indice_2: 'b' })).toEqual(['a', 'b']);
    expect('erreurs' in lireLigne({ ...base, hint_1: 'x'.repeat(1001) })).toBe(true);
  });
});

describe('indices présentés à l’élève', () => {
  it('seul le nombre d’indices est envoyé, jamais leur texte', () => {
    const c = contenu({ ...qcm, hints: ['Pensez au symbole', 'Commence par N'] });
    expect(c.hintCount).toBe(2);
    expect(JSON.stringify(c)).not.toMatch(/Pensez|Commence/);
    expect(contenu(qcm).hintCount).toBe(0);
  });
});
