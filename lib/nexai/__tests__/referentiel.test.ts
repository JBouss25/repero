import { describe, it, expect, afterEach, vi } from 'vitest';
import { lireReferentiel, chargerReferentiel, ReferentielErreur } from '../referentiel';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('référentiel NexAI', () => {
  it('garde les compétences valides, ignore les codes invalides et les doublons', () => {
    const r = lireReferentiel({ competences: [
      { code: 'MATHS-LYC-FACTORISATION', label: 'Factorisation', level: 'Lycée', subject: 'Maths' },
      { code: 'mauvais code', label: 'x' },
      { code: 'MATHS-LYC-FACTORISATION', label: 'doublon' },
      { code: 'SVT-CPGE-GENETIQUE', label: '' },
      { code: 'PC-COL-OHM', label: 'Loi d’Ohm' },
    ] });
    expect(r.competences).toEqual([
      { code: 'MATHS-LYC-FACTORISATION', label: 'Factorisation', level: 'Lycée', subject: 'Maths' },
      { code: 'PC-COL-OHM', label: 'Loi d’Ohm', level: null, subject: null },
    ]);
    expect(r.ignorees).toBe(3);
  });
  it('réponse illisible : erreur claire', () => {
    expect(() => lireReferentiel({})).toThrow(ReferentielErreur);
  });
  it('sans clé : pas d’appel à NexAI', async () => {
    vi.stubEnv('REFERENTIEL_CLE_REPERO', '');
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    await expect(chargerReferentiel()).rejects.toThrow(/REFERENTIEL_CLE_REPERO/);
    expect(f).not.toHaveBeenCalled();
  });
  it('envoie la clé en Bearer et signale une clé refusée', async () => {
    vi.stubEnv('REFERENTIEL_CLE_REPERO', 'k'.repeat(40));
    vi.stubEnv('NEXAI_URL', 'https://nexai.test/');
    const f = vi.fn(async () => new Response('{}', { status: 401 })); vi.stubGlobal('fetch', f);
    await expect(chargerReferentiel()).rejects.toThrow(/refuse la clé/);
    expect(f).toHaveBeenCalledWith('https://nexai.test/api/interne/referentiel', expect.objectContaining({ headers: { Authorization: `Bearer ${'k'.repeat(40)}` } }));
  });
});
