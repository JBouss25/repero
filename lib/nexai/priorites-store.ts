import { prisma } from '@/lib/db/client';
import { aConsolider, DUREE_PRIORITE_MS, type MessageNexai } from './priorites';

/** Enregistre les résultats de NexAI : priorité posée (note < 12) ou levée (note ≥ 12). */
export async function appliquerResultats(m: MessageNexai, maintenant = new Date()): Promise<{ posees: number; levees: number }> {
  let posees = 0, levees = 0;
  for (const r of m.resultats) {
    if (aConsolider(r.score)) {
      await prisma.nexaiPriorite.upsert({
        where: { studentId_competenceId: { studentId: m.eleve, competenceId: r.code } },
        create: { studentId: m.eleve, competenceId: r.code, score: r.score, expiresAt: new Date(maintenant.getTime() + DUREE_PRIORITE_MS) },
        update: { score: r.score, expiresAt: new Date(maintenant.getTime() + DUREE_PRIORITE_MS) },
      });
      posees++;
    } else {
      levees += (await prisma.nexaiPriorite.deleteMany({ where: { studentId: m.eleve, competenceId: r.code } })).count;
    }
  }
  return { posees, levees };
}

/** Compétences à consolider d'un élève, de la plus faible à la moins faible (priorités non expirées). */
export async function prioritesEleve(studentId: string, maintenant = new Date()): Promise<string[]> {
  const r = await prisma.nexaiPriorite.findMany({
    where: { studentId, expiresAt: { gt: maintenant } }, orderBy: [{ score: 'asc' }, { updatedAt: 'desc' }], take: 10, select: { competenceId: true },
  });
  return r.map((x) => x.competenceId);
}
