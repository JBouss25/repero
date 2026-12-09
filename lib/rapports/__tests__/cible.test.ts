import { describe, it, expect } from 'vitest';
import { cibleRapport, estPersonnel } from '../cible';

const centre = new Set(['eleve-a', 'eleve-b']);

describe('accès au rapport', () => {
  it('un élève ne voit que son propre rapport, même s’il demande un autre élève', () => {
    expect(cibleRapport({ sub: 'eleve-a', roles: ['student'] }, 'eleve-b', centre)).toEqual({ type: 'eleve', studentId: 'eleve-a', personnel: false });
  });
  it('un parent ne voit aucune donnée tant que son compte n’est pas relié', () => {
    expect(cibleRapport({ sub: 'p1', roles: ['parent'] }, 'eleve-a', centre)).toEqual({ type: 'parent_non_relie' });
    expect(cibleRapport({ sub: 'p1', roles: ['parent'] }, null, centre)).toEqual({ type: 'parent_non_relie' });
  });
  it('le personnel choisit un élève du centre ; un élève d’un autre centre est refusé', () => {
    const tuteur = { sub: 't1', roles: ['tutor' as const] };
    expect(cibleRapport(tuteur, null, centre)).toEqual({ type: 'choisir' });
    expect(cibleRapport(tuteur, 'eleve-b', centre)).toEqual({ type: 'eleve', studentId: 'eleve-b', personnel: true });
    expect(cibleRapport({ sub: 'd1', roles: ['school_admin'] }, 'eleve-ailleurs', centre)).toEqual({ type: 'choisir' });
  });
  it('sans rôle reconnu : interdit', () => {
    expect(cibleRapport({ sub: 'x', roles: [] }, 'eleve-a', centre)).toEqual({ type: 'interdit' });
  });
  it('personnel = tuteur ou direction', () => {
    expect(estPersonnel(['tutor'])).toBe(true);
    expect(estPersonnel(['school_admin'])).toBe(true);
    expect(estPersonnel(['student', 'parent'])).toBe(false);
  });
});
