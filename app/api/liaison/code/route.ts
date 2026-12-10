import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// L'élève crée un code de liaison pour son parent (usage unique, 72 heures). Ses anciens codes inutilisés sont annulés.
export async function POST(): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!session.user.roles.includes('student')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const { creerCode } = await import('@/lib/liaison/store');
  try {
    const r = await creerCode(session.user.tenantId, session.user.sub);
    return NextResponse.json({ code: r.code, expiresAt: r.expiresAt.toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[API /liaison/code]', (err as Error).message);
    return NextResponse.json({ error: 'SERVER_ERROR' }, { status: 500 });
  }
}
