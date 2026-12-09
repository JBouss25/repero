import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { sendWeeklyParentReport } from '@/lib/services/report-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAuthorized(req: Request): boolean {
  const auth = req.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return auth === `Bearer ${secret}`;
}

// Rapport du lundi : un e-mail par parent relié à l'élève. Sans liaison parent-enfant, rien n'est envoyé.
export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  let envoyes = 0, sansDestinataire = 0, erreurs = 0;
  for (let skip = 0; ; skip += 200) {
    const eleves = await prisma.streak.findMany({ select: { tenantId: true, studentId: true }, orderBy: { id: 'asc' }, skip, take: 200 });
    for (const s of eleves) {
      try {
        if ((await sendWeeklyParentReport(s.tenantId, s.studentId)) === 'envoye') envoyes++; else sansDestinataire++;
      } catch (err) {
        erreurs++;
        console.error('[Rapport hebdomadaire]', (err as Error).message);
      }
    }
    if (eleves.length < 200) break;
  }
  return NextResponse.json({ envoyes, sansDestinataire, erreurs });
}
