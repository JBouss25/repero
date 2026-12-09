import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Retrait d'un lien parent-enfant, par l'élève ou par le parent concerné.
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { retirerLien } = await import('@/lib/liaison/store');
  try {
    return (await retirerLien(id, session.user.sub)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  } catch (err) {
    console.error('[API /liaison/retirer]', (err as Error).message);
    return NextResponse.json({ error: 'SERVER_ERROR' }, { status: 500 });
  }
}
