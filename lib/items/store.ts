// Accès base des items : contenu présenté en session, correction et import.
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/client';
import { contenu, corriger, estJouable, type ItemContent, type ItemImport, type ItemRow, type Verdict } from './logic';
import type { CompetenceImport } from './competences';

/** Filtre Prisma : items que le serveur sait corriger (le contrôle fin est refait par estJouable). */
export const JOUABLE: Prisma.ItemWhereInput = {
  OR: [
    { format: 'numeric', numericAnswer: { not: null } },
    { format: { not: 'numeric' }, distractors: { some: { isCorrect: true } } },
  ],
};

const AVEC_OPTIONS = { distractors: { orderBy: { position: 'asc' } } } as const;

/** Contenu des items d'une session (sans les bonnes réponses), pour le tenant de l'élève. */
export async function contenusSession(tenantId: string, ids: string[]): Promise<Map<string, ItemContent>> {
  if (!ids.length) return new Map();
  const rows = await prisma.item.findMany({ where: { tenantId, id: { in: [...new Set(ids)] } }, include: AVEC_OPTIONS });
  const m = new Map<string, ItemContent>();
  for (const r of rows as ItemRow[]) if (estJouable(r)) m.set(r.id, contenu(r));
  return m;
}

export type Correction =
  | { ok: true; verdict: Verdict; targetTimeS: number; hintCount: number }
  | { ok: false; code: 'NOT_FOUND' | 'NOT_PLAYABLE' };

export async function corrigerReponse(
  tenantId: string, itemId: string, rep: { optionId?: string | null; value?: string | number | null },
): Promise<Correction> {
  const r = await prisma.item.findFirst({ where: { id: itemId, tenantId }, include: AVEC_OPTIONS });
  if (!r) return { ok: false, code: 'NOT_FOUND' };
  if (!estJouable(r as ItemRow)) return { ok: false, code: 'NOT_PLAYABLE' };
  return { ok: true, verdict: corriger(r as ItemRow, rep), targetTimeS: r.targetTimeS, hintCount: r.hints.length };
}

/** Texte de l'indice n (1, 2, 3…) d'un item jouable du tenant ; null s'il n'existe pas. */
export async function indice(tenantId: string, itemId: string, n: number): Promise<string | null> {
  const r = await prisma.item.findFirst({ where: { id: itemId, tenantId }, select: { hints: true } });
  return r?.hints[n - 1] ?? null;
}

/** Clé de doublon : même compétence et même énoncé (espaces et casse ignorés). */
export const cleItem = (competenceId: string, label: string) =>
  `${competenceId.trim().toLowerCase()}|${label.replace(/\s+/g, ' ').trim().toLowerCase()}`;

/** Crée les items absents ; ceux déjà présents (même compétence, même énoncé) sont ignorés. */
export async function importerItems(tenantId: string, items: ItemImport[]): Promise<{ crees: number; ignores: number }> {
  const existants = await prisma.item.findMany({
    where: { tenantId, competenceId: { in: [...new Set(items.map((i) => i.competenceId))] } },
    select: { competenceId: true, label: true },
  });
  const vus = new Set(existants.map((e) => cleItem(e.competenceId, e.label)));
  const nouveaux = items.filter((i) => { const k = cleItem(i.competenceId, i.label); if (vus.has(k)) return false; vus.add(k); return true; });
  for (let k = 0; k < nouveaux.length; k += 100) {
    await prisma.$transaction(nouveaux.slice(k, k + 100).map((i) => prisma.item.create({
      data: {
        tenantId, competenceId: i.competenceId, chapter: i.chapter, level: i.level, bloom: i.bloom, difficulty: i.difficulty,
        curriculum: i.curriculum, targetTimeS: i.targetTimeS, format: i.format, phases: i.phases, label: i.label,
        imageUrl: i.imageUrl, explanation: i.explanation, numericAnswer: i.numericAnswer, numericTolerance: i.numericTolerance, hints: i.hints,
        distractors: { create: i.options.map((o) => ({ label: o.label, errorType: o.errorType, position: o.position, isCorrect: o.isCorrect })) },
      },
    })));
  }
  return { crees: nouveaux.length, ignores: items.length - nouveaux.length };
}

/** Codes du référentiel de compétences du centre (vide si le centre n'en a pas). */
export async function codesCompetences(tenantId: string): Promise<Set<string>> {
  const r = await prisma.competence.findMany({ where: { tenantId }, select: { code: true } });
  return new Set(r.map((c) => c.code));
}

/** Enregistre le référentiel : compétences nouvelles créées, intitulé, niveau et matière mis à jour pour les autres. */
export async function enregistrerCompetences(tenantId: string, cs: CompetenceImport[]): Promise<number> {
  for (let k = 0; k < cs.length; k += 100) {
    await prisma.$transaction(cs.slice(k, k + 100).map((c) => prisma.competence.upsert({
      where: { tenantId_code: { tenantId, code: c.code } },
      create: { tenantId, code: c.code, label: c.label, level: c.level, subject: c.subject },
      update: { label: c.label, level: c.level, subject: c.subject },
    })));
  }
  return cs.length;
}

/** Intitulés des compétences (code → intitulé) ; un code sans intitulé s'affiche tel quel. */
export async function intitules(tenantId: string, codes: string[]): Promise<Map<string, string>> {
  if (!codes.length) return new Map();
  const r = await prisma.competence.findMany({ where: { tenantId, code: { in: [...new Set(codes)] } }, select: { code: true, label: true } });
  return new Map(r.map((c) => [c.code, c.label]));
}

/** Compteurs de la page d'administration. */
export async function compteurs(tenantId: string): Promise<{ total: number; jouables: number; competences: number }> {
  const [total, jouables, competences] = await Promise.all([
    prisma.item.count({ where: { tenantId } }),
    prisma.item.count({ where: { tenantId, ...JOUABLE } }),
    prisma.competence.count({ where: { tenantId } }),
  ]);
  return { total, jouables, competences };
}
