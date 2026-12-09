import { describe, it, expect } from 'vitest';
import { cibleRapport, estPersonnel } from '../cible';

const centre = new Set(['eleve-a', 'eleve-b']);
const T = 'centre-1';

describe('accès au rapport', () => {
  it('un élève ne voit que son propre rapport, même s’il demande un autre élève', () => {
    expect(cibleRapport({ sub: 'eleve-a', tenantId: T, roles: ['student'] }, 'eleve-b', centre))
      .toEqual({ type: 'eleve', tenantId: T, studentId: 'eleve-a', vue: 'eleve' });
  });
  it('un parent sans enfant relié ne voit aucune donnée', () => {
    expect(cibleRapport({ sub: 'p1', tenantId: T, roles: ['parent'] }, 'eleve-a', centre)).toEqual({ type: 'parent_non_relie' });
  });
  it('un parent voit son enfant relié, dans le centre de l’enfant', () => {
    const p = { sub: 'p1', tenantId: 'autre', roles: ['parent' as const] };
    const un = [{ tenantId: T, studentId: 'eleve-a' }];
    expect(cibleRapport(p, null, centre, un)).toEqual({ type: 'eleve', tenantId: T, studentId: 'eleve-a', vue: 'parent' });
    // un élève non relié demandé dans l'adresse : on retombe sur l'enfant relié
    expect(cibleRapport(p, 'eleve-b', centre, un)).toEqual({ type: 'eleve', tenantId: T, studentId: 'eleve-a', vue: 'parent' });
  });
  it('un parent de plusieurs enfants choisit, et ne peut pas demander un autre élève', () => {
    const p = { sub: 'p1', tenantId: T, roles: ['parent' as const] };
    const deux = [{ tenantId: T, studentId: 'eleve-a' }, { tenantId: 'c2', studentId: 'eleve-z' }];
    expect(cibleRapport(p, null, centre, deux)).toEqual({ type: 'choisir_enfant' });
    expect(cibleRapport(p, 'eleve-b', centre, deux)).toEqual({ type: 'choisir_enfant' });
    expect(cibleRapport(p, 'eleve-z', centre, deux)).toEqual({ type: 'eleve', tenantId: 'c2', studentId: 'eleve-z', vue: 'parent' });
  });
  it('le personnel choisit un élève du centre ; un élève d’un autre centre est refusé', () => {
    const tuteur = { sub: 't1', tenantId: T, roles: ['tutor' as const] };
    expect(cibleRapport(tuteur, null, centre)).toEqual({ type: 'choisir' });
    expect(cibleRapport(tuteur, 'eleve-b', centre)).toEqual({ type: 'eleve', tenantId: T, studentId: 'eleve-b', vue: 'personnel' });
    expect(cibleRapport({ sub: 'd1', tenantId: T, roles: ['school_admin'] }, 'eleve-ailleurs', centre)).toEqual({ type: 'choisir' });
  });
  it('sans rôle reconnu : interdit', () => {
    expect(cibleRapport({ sub: 'x', tenantId: T, roles: [] }, 'eleve-a', centre)).toEqual({ type: 'interdit' });
  });
  it('personnel = tuteur ou direction', () => {
    expect(estPersonnel(['tutor'])).toBe(true);
    expect(estPersonnel(['student', 'parent'])).toBe(false);
  });
});
