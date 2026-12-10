import { describe, it, expect } from 'vitest';
import { signer, signatureValide, lireMessage, aConsolider } from '../priorites';

const CLE = 'k'.repeat(40);

describe('résultats NexAI → Repero', () => {
  it('signature : valide, refusée si corps, clé ou date changent', () => {
    const now = 1_800_000_000_000, date = String(now / 1000), corps = '{"a":1}';
    const sig = signer(CLE, date, corps);
    expect(signatureValide(CLE, date, corps, sig, now)).toBe(true);
    expect(signatureValide(CLE, date, '{"a":2}', sig, now)).toBe(false);
    expect(signatureValide('x'.repeat(40), date, corps, sig, now)).toBe(false);
    expect(signatureValide(CLE, date, corps, sig, now + 301_000)).toBe(false);
  });
  it('message : élève, codes et notes sur 20 seulement', () => {
    expect(lireMessage({ eleve: 'u_abc123', resultats: [{ code: 'MATHS-LYC-FACTO', score: 8.5 }] }))
      .toEqual({ eleve: 'u_abc123', resultats: [{ code: 'MATHS-LYC-FACTO', score: 8.5 }] });
    expect(lireMessage({ eleve: 'u_abc', resultats: [{ code: 'mauvais code', score: 8 }] })).toEqual({ raison: 'code' });
    expect(lireMessage({ eleve: 'u_abc', resultats: [{ code: 'A', score: 25 }] })).toEqual({ raison: 'score' });
    expect(lireMessage({ eleve: 'u_abc', resultats: [] })).toEqual({ raison: 'resultats' });
    expect(lireMessage({ eleve: '<script>', resultats: [{ code: 'A', score: 1 }] })).toEqual({ raison: 'eleve' });
  });
  it('seuil : à consolider sous 12/20', () => {
    expect(aConsolider(11.5)).toBe(true);
    expect(aConsolider(12)).toBe(false);
  });
});
