import { Resend } from 'resend';
import { prisma } from '@/lib/db/client';
import { intitules } from '@/lib/items/store';
import { contenuRapport } from '@/lib/rapports/email';

const FROM = `Repero <${process.env.RESEND_FROM_EMAIL ?? 'onboarding@resend.dev'}>`;

/** Adresses des parents reliés à l'élève par un code (page Rapports). Sans parent relié, aucun envoi. */
export async function destinatairesRapport(tenantId: string, studentId: string): Promise<string[]> {
  const liens = await prisma.parentLink.findMany({ where: { tenantId, studentId }, select: { parentEmail: true } });
  return [...new Set(liens.map((l) => l.parentEmail).filter(Boolean))];
}

export type ResultatRapport = 'envoye' | 'sans_destinataire';

export async function sendWeeklyParentReport(tenantId: string, studentId: string): Promise<ResultatRapport> {
  const destinataires = await destinatairesRapport(tenantId, studentId);
  if (!destinataires.length) return 'sans_destinataire';

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [sessions, mastery, alertes] = await Promise.all([
    prisma.sessionLog.count({ where: { tenantId, studentId, composedAt: { gte: weekAgo } } }),
    prisma.mastery.findMany({ where: { tenantId, studentId }, orderBy: { pMastery: 'desc' }, take: 3 }),
    prisma.tutorAlert.count({ where: { tenantId, studentId, resolved: false } }),
  ]);
  const noms = await intitules(tenantId, mastery.map((m) => m.competenceId));
  const base = process.env.REPERO_BASE_URL;
  const c = contenuRapport({
    sessions, alertes,
    competences: mastery.map((m) => ({ intitule: noms.get(m.competenceId) ?? m.competenceId, maitrise: m.pMastery, acquise: m.mastered })),
    lien: base ? `${base.replace(/\/$/, '')}/reports` : null,
  });
  // Un e-mail par parent : aucune adresse n'est visible des autres destinataires.
  const resend = new Resend(process.env.RESEND_API_KEY);
  for (const to of destinataires) await resend.emails.send({ from: FROM, to, subject: c.sujet, text: c.texte, html: c.html });
  return 'envoye';
}
