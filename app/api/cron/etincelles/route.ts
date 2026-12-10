import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { envoyer, etincellePour, etincellesActives, PAUSE_MAX_JOURS } from '@/lib/etincelles/repero';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_ENVOIS = 500; // oostudy.ma accepte 600 envois par heure et par plateforme

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get('authorization') === `Bearer ${secret}`;
}

// Tâche quotidienne : routine interrompue (7 à 30 jours) ou palier de régularité atteint. Voir lib/etincelles/repero.ts.
export async function GET(req: Request) {
  if (!isAuthorized(req)) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!etincellesActives()) return NextResponse.json({ ok: true, config: false });
  const maintenant = new Date();
  const series = await prisma.streak.findMany({
    where: { lastActiveAt: { gte: new Date(maintenant.getTime() - (PAUSE_MAX_JOURS + 1) * 86400e3) } },
    select: { studentId: true, current: true, longest: true, lastActiveAt: true },
  });
  // Un élève n'a qu'un centre, mais on ne garde que sa série la plus récente par prudence.
  const parEleve = new Map<string, (typeof series)[number]>();
  for (const s of series) {
    const d = parEleve.get(s.studentId);
    if (!d || (s.lastActiveAt?.getTime() ?? 0) > (d.lastActiveAt?.getTime() ?? 0)) parEleve.set(s.studentId, s);
  }
  const compte: Record<string, number> = {};
  let envois = 0;
  for (const s of parEleve.values()) {
    const e = etincellePour(s, maintenant);
    if (!e) continue;
    if (envois >= MAX_ENVOIS) { compte.reporte = (compte.reporte ?? 0) + 1; continue; }
    envois++;
    const r = await envoyer(s.studentId, e);
    compte[r] = (compte[r] ?? 0) + 1;
  }
  return NextResponse.json({ ok: true, ...compte });
}
