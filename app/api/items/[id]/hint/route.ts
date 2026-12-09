import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Indice n d'un item (?n=1, 2, 3), demandé par l'élève pendant sa séance. Le texte n'est envoyé qu'à ce moment-là ;
// la réponse indique ensuite combien d'indices ont servi, ce qui réduit le gain de maîtrise.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { id } = await ctx.params;
  const n = Number(new URL(req.url).searchParams.get('n'));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(n) || n < 1 || n > 3) return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });

  const { indice } = await import('@/lib/items/store');
  try {
    const texte = await indice(session.user.tenantId, id, n);
    if (texte == null) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    return NextResponse.json({ n, texte }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err) {
    console.error('[API /items/hint]', (err as Error).message);
    return NextResponse.json({ error: 'SERVER_ERROR' }, { status: 500 });
  }
}
