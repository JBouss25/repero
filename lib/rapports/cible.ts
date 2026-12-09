// Qui peut voir le rapport de quel élève. Repero ne connaît pas encore les liens parent-enfant :
// un parent ne voit donc aucune donnée tant que son compte n'est pas relié à son enfant.
import type { Role } from '@/lib/types';

export type Cible =
  | { type: 'eleve'; studentId: string; personnel: boolean }
  | { type: 'choisir' }
  | { type: 'parent_non_relie' }
  | { type: 'interdit' };

const PERSONNEL: Role[] = ['tutor', 'school_admin'];

/** Rôles qui voient le lien « Rapports » dans le menu. */
export const ROLES_RAPPORTS: Role[] = ['student', 'parent', 'tutor', 'school_admin'];

/**
 * @param demande identifiant d'élève demandé dans l'adresse (?eleve=…), pour le personnel du centre
 * @param elevesDuCentre identifiants des élèves du centre (seuls ceux-là peuvent être demandés)
 */
export function cibleRapport(user: { sub: string; roles: Role[] }, demande: string | null, elevesDuCentre: Set<string>): Cible {
  if (user.roles.some((r) => PERSONNEL.includes(r))) {
    if (!demande) return { type: 'choisir' };
    return elevesDuCentre.has(demande) ? { type: 'eleve', studentId: demande, personnel: true } : { type: 'choisir' };
  }
  if (user.roles.includes('student')) return { type: 'eleve', studentId: user.sub, personnel: false };
  if (user.roles.includes('parent')) return { type: 'parent_non_relie' };
  return { type: 'interdit' };
}

/** Pages réservées au personnel du centre (tuteurs, direction). */
export const estPersonnel = (roles: Role[]) => roles.some((r) => PERSONNEL.includes(r));
