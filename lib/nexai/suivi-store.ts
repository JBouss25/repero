import { prisma } from '@/lib/db/client';
import { intitules } from '@/lib/items/store';
import { etatRoutine, type CompetenceSuivie, type Resume } from './suivi';

/** Résumé de la routine de chaque élève demandé (tous centres confondus : un élève n'a qu'un centre). */
export async function resumes(eleves: string[], maintenant = Date.now()): Promise<Record<string, Resume>> {
  const [series, maitrises] = await Promise.all([
    prisma.streak.findMany({ where: { studentId: { in: eleves } }, select: { studentId: true, current: true, lastActiveAt: true } }),
    prisma.mastery.findMany({ where: { studentId: { in: eleves } }, select: { studentId: true, pMastery: true, mastered: true } }),
  ]);
  const out: Record<string, Resume> = {};
  for (const sub of eleves) {
    const s = series.filter((x) => x.studentId === sub).sort((a, b) => (b.lastActiveAt?.getTime() ?? 0) - (a.lastActiveAt?.getTime() ?? 0))[0] ?? null;
    const m = maitrises.filter((x) => x.studentId === sub);
    out[sub] = {
      ...etatRoutine(s, m.length, maintenant),
      serie: s?.current ?? 0,
      maitriseMoyenne: m.length ? Math.round((m.reduce((t, x) => t + x.pMastery, 0) / m.length) * 100) : null,
      acquises: m.filter((x) => x.mastered).length,
      suivies: m.length,
    };
  }
  return out;
}

/** Détail par compétence d'un élève, de la moins maîtrisée à la plus maîtrisée (30 au plus). */
export async function competencesSuivies(sub: string, maintenant = new Date()): Promise<CompetenceSuivie[]> {
  const m = await prisma.mastery.findMany({ where: { studentId: sub }, orderBy: { pMastery: 'asc' }, take: 30, select: { tenantId: true, competenceId: true, pMastery: true, mastered: true } });
  if (!m.length) return [];
  const prio = new Set((await prisma.nexaiPriorite.findMany({ where: { studentId: sub, expiresAt: { gt: maintenant } }, select: { competenceId: true } })).map((p) => p.competenceId));
  const noms = await intitules(m[0].tenantId, m.map((x) => x.competenceId));
  return m.map((x) => ({ code: x.competenceId, label: noms.get(x.competenceId) ?? x.competenceId, maitrise: Math.round(x.pMastery * 100), acquise: x.mastered, aConsolider: prio.has(x.competenceId) }));
}
