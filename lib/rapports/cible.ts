// Qui peut voir le rapport de quel élève.
import type { Role } from '@/lib/types';

export type Cible =
  | { type: 'eleve'; tenantId: string; studentId: string; vue: 'eleve' | 'parent' | 'personnel' }
  | { type: 'choisir' }
  | { type: 'choisir_enfant' }
  | { type: 'parent_non_relie' }
  | { type: 'interdit' };

const PERSONNEL: Role[] = ['tutor', 'school_admin'];

/** Rôles qui voient le lien « Rapports » dans le menu. */
export const ROLES_RAPPORTS: Role[] = ['student', 'parent', 'tutor', 'school_admin'];

/**
 * @param demande identifiant d'élève demandé dans l'adresse (?eleve=…)
 * @param elevesDuCentre élèves du centre de l'utilisateur (personnel)
 * @param enfants élèves reliés au parent, avec leur centre
 */
export function cibleRapport(
  user: { sub: string; tenantId: string; roles: Role[] }, demande: string | null,
  elevesDuCentre: Set<string>, enfants: { tenantId: string; studentId: string }[] = [],
): Cible {
  if (user.roles.some((r) => PERSONNEL.includes(r))) {
    if (!demande) return { type: 'choisir' };
    return elevesDuCentre.has(demande) ? { type: 'eleve', tenantId: user.tenantId, studentId: demande, vue: 'personnel' } : { type: 'choisir' };
  }
  if (user.roles.includes('student')) return { type: 'eleve', tenantId: user.tenantId, studentId: user.sub, vue: 'eleve' };
  if (user.roles.includes('parent')) {
    if (!enfants.length) return { type: 'parent_non_relie' };
    const e = (demande && enfants.find((x) => x.studentId === demande)) || (enfants.length === 1 ? enfants[0] : null);
    return e ? { type: 'eleve', tenantId: e.tenantId, studentId: e.studentId, vue: 'parent' } : { type: 'choisir_enfant' };
  }
  return { type: 'interdit' };
}

/** Pages réservées au personnel du centre (tuteurs, direction). */
export const estPersonnel = (roles: Role[]) => roles.some((r) => PERSONNEL.includes(r));
