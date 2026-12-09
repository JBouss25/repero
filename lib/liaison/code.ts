// Codes de liaison parent-enfant : générés par l'élève, saisis par le parent. Sans accès à la base.
import { createHash, randomInt } from 'node:crypto';

/** Sans 0/O, 1/I/L : lisible à voix haute et au téléphone. 31^8 ≈ 8,5 × 10^11 combinaisons. */
export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LONGUEUR = 8;
export const VALIDITE_MS = 72 * 60 * 60 * 1000;
export const MAX_PARENTS = 4;

/** Code affiché à l'élève : « ABCD-2345 ». */
export function genererCode(alea: (n: number) => number = randomInt): string {
  let c = '';
  for (let i = 0; i < LONGUEUR; i++) c += ALPHABET[alea(ALPHABET.length)];
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

/** Saisie du parent → forme canonique (majuscules, sans tiret ni espace), ou null si ce n'est pas un code possible. */
export function normaliserCode(saisie: string): string | null {
  const c = saisie.toUpperCase().replace(/[\s-]/g, '');
  if (c.length !== LONGUEUR) return null;
  return [...c].every((x) => ALPHABET.includes(x)) ? c : null;
}

/** Empreinte enregistrée en base (le code lui-même n'est jamais stocké). */
export function empreinte(codeNormalise: string): string {
  return createHash('sha256').update(`repero-liaison:${codeNormalise}`).digest('hex');
}

/** « jamal.b@exemple.ma » → « ja•••@exemple.ma » : l'élève reconnaît le compte sans que l'adresse entière soit affichée. */
export function masquerEmail(email: string): string {
  const [nom, domaine] = email.split('@');
  if (!domaine) return '•••';
  return `${nom.slice(0, 2)}•••@${domaine}`;
}
