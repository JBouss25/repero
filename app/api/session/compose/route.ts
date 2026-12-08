import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const { composeSessionForStudent } = await import('@/lib/services/session-service');
  const { contenusSession } = await import('@/lib/items/store');

  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const composed = await composeSessionForStudent(session.user.tenantId, session.user.sub);
  // Énoncé, image et options (mélangées) de chaque item ; jamais la bonne réponse.
  // Un même item retenu par deux règles n'est posé qu'une fois.
  const contenus = await contenusSession(session.user.tenantId, composed.items.map((s) => s.item.id));
  const vus = new Set<string>();
  const items = composed.items.flatMap((s) => {
    const content = contenus.get(s.item.id);
    if (!content || vus.has(s.item.id)) return [];
    vus.add(s.item.id);
    return [{ ...s, content }];
  });
  return NextResponse.json({ ...composed, items });
}
