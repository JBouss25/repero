// Accès base de la liaison parent-enfant.
import { prisma } from '@/lib/db/client';
import { empreinte, genererCode, MAX_PARENTS, normaliserCode, VALIDITE_MS } from './code';

/** Nouveau code pour l'élève ; ses codes encore inutilisés sont annulés. */
export async function creerCode(tenantId: string, studentId: string): Promise<{ code: string; expiresAt: Date }> {
  const code = genererCode();
  const expiresAt = new Date(Date.now() + VALIDITE_MS);
  await prisma.$transaction([
    prisma.linkCode.deleteMany({ where: { tenantId, studentId, usedAt: null } }),
    prisma.linkCode.create({ data: { tenantId, studentId, codeHash: empreinte(normaliserCode(code) as string), expiresAt } }),
  ]);
  return { code, expiresAt };
}

export type ResultatCode = { ok: true; studentId: string } | { ok: false; raison: 'invalide' | 'expire' | 'soi_meme' | 'complet' };

/** Le parent saisit le code : lien créé (ou déjà présent), code consommé. */
export async function utiliserCode(parent: { sub: string; email: string }, saisie: string): Promise<ResultatCode> {
  const n = normaliserCode(saisie);
  if (!n) return { ok: false, raison: 'invalide' };
  return prisma.$transaction(async (tx) => {
    const c = await tx.linkCode.findUnique({ where: { codeHash: empreinte(n) } });
    if (!c || c.usedAt) return { ok: false, raison: 'invalide' } as const;
    if (c.expiresAt.getTime() < Date.now()) return { ok: false, raison: 'expire' } as const;
    if (c.studentId === parent.sub) return { ok: false, raison: 'soi_meme' } as const;
    const existe = await tx.parentLink.findUnique({ where: { parentId_studentId: { parentId: parent.sub, studentId: c.studentId } } });
    if (!existe && (await tx.parentLink.count({ where: { tenantId: c.tenantId, studentId: c.studentId } })) >= MAX_PARENTS) {
      return { ok: false, raison: 'complet' } as const;
    }
    // Consommation conditionnelle : deux saisies simultanées du même code ne peuvent pas réussir toutes les deux.
    const pris = await tx.linkCode.updateMany({ where: { id: c.id, usedAt: null }, data: { usedAt: new Date() } });
    if (pris.count !== 1) return { ok: false, raison: 'invalide' } as const;
    await tx.parentLink.upsert({
      where: { parentId_studentId: { parentId: parent.sub, studentId: c.studentId } },
      create: { tenantId: c.tenantId, studentId: c.studentId, parentId: parent.sub, parentEmail: parent.email },
      update: { parentEmail: parent.email },
    });
    return { ok: true, studentId: c.studentId } as const;
  });
}

/** Enfants reliés au parent (avec le centre de chacun). */
export async function enfantsDuParent(parentId: string) {
  return prisma.parentLink.findMany({ where: { parentId }, orderBy: { createdAt: 'asc' }, select: { id: true, tenantId: true, studentId: true } });
}

/** Parents reliés à l'élève (adresse complète : à masquer avant affichage). */
export async function parentsDeLEleve(tenantId: string, studentId: string) {
  return prisma.parentLink.findMany({ where: { tenantId, studentId }, orderBy: { createdAt: 'asc' }, select: { id: true, parentEmail: true, createdAt: true } });
}

/** Retire un lien : seul l'élève concerné ou le parent concerné le peut. */
export async function retirerLien(id: string, par: string): Promise<boolean> {
  const r = await prisma.parentLink.deleteMany({ where: { id, OR: [{ studentId: par }, { parentId: par }] } });
  return r.count === 1;
}

/** Met à jour l'adresse du parent quand elle a changé dans son compte OoStudy. */
export async function rafraichirEmailParent(parentId: string, email: string): Promise<void> {
  if (email) await prisma.parentLink.updateMany({ where: { parentId, NOT: { parentEmail: email } }, data: { parentEmail: email } });
}
