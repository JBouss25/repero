import { describe, it, expect } from 'vitest';
import { etatRoutine, lireDemande } from '../suivi';

const J = 86400_000, NOW = Date.UTC(2026, 11, 10, 12);

describe('suivi Repero pour NexAI', () => {
  it('état de la routine', () => {
    expect(etatRoutine(null, 0, NOW)).toEqual({ etat: 'inconnu', joursSansSeance: null });
    expect(etatRoutine({ lastActiveAt: null }, 0, NOW)).toEqual({ etat: 'jamais', joursSansSeance: null });
    expect(etatRoutine({ lastActiveAt: new Date(NOW - 1 * J) }, 3, NOW)).toEqual({ etat: 'actif', joursSansSeance: 1 });
    expect(etatRoutine({ lastActiveAt: new Date(NOW - 3 * J) }, 3, NOW)).toEqual({ etat: 'en_pause', joursSansSeance: 3 });
  });
  it('demande : 1 à 200 élèves ; détail pour un seul', () => {
    expect(lireDemande({ eleves: ['u_a', 'u_a', 'u_b'] })).toEqual({ eleves: ['u_a', 'u_b'], detail: false });
    expect(lireDemande({ eleves: ['u_a'], detail: true })).toEqual({ eleves: ['u_a'], detail: true });
    expect(lireDemande({ eleves: ['u_a', 'u_b'], detail: true })).toEqual({ raison: 'detail' });
    expect(lireDemande({ eleves: [] })).toEqual({ raison: 'eleves' });
    expect(lireDemande({ eleves: ['<x>'] })).toEqual({ raison: 'eleve' });
  });
});
