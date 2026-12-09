import { describe, it, expect } from 'vitest';
import { genererCode, normaliserCode, empreinte, masquerEmail } from '../code';

describe('code de liaison', () => {
  it('génère XXXX-XXXX sans caractères ambigus', () => {
    for (let i = 0; i < 50; i++) expect(genererCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });
  it('normalise la saisie et refuse les codes invalides', () => {
    expect(normaliserCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(normaliserCode('ab cd 23 45')).toBe('ABCD2345');
    expect(normaliserCode('ABCD-O345')).toBeNull();
    expect(normaliserCode('ABCD-1345')).toBeNull();
    expect(normaliserCode('ABCD-I345')).toBeNull();
    expect(normaliserCode('ABC-2345')).toBeNull();
    expect(normaliserCode('')).toBeNull();
  });
  it('empreinte déterministe, différente du code', () => {
    expect(empreinte('ABCD2345')).toBe(empreinte('ABCD2345'));
    expect(empreinte('ABCD2345')).not.toBe(empreinte('ABCD2346'));
    expect(empreinte('ABCD2345')).toMatch(/^[0-9a-f]{64}$/);
  });
  it('masque l’adresse du parent', () => {
    expect(masquerEmail('jamila@exemple.ma')).toBe('ja•••@exemple.ma');
  });
});
