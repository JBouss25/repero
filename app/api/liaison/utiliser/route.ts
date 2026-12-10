import { NextResponse } from 'next/server';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Corps = z.object({ code: z.string().min(1).max(32) });
const MESSAGES = {
  invalide: 'Ce code n’est pas reconnu. Vérifiez-le auprès de votre enfant, ou demandez-lui d’en créer un nouveau.',
  expire: 'Ce code a expiré (il est valable 72 heures). Demandez à votre enfant d’en créer un nouveau.',
  soi_meme: 'Ce code a été créé par votre propre compte : il doit être saisi depuis le compte du parent.',
  complet: 'Cet élève est déjà relié à 4 parents. Il peut en retirer un depuis sa page Rapports.',
} as const;

// Le parent saisit le code donné par son enfant : les deux comptes sont reliés.
export async function POST(req: Request): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!session.user.roles.includes('parent')) return NextResponse.json({ error: 'Seul un compte parent peut saisir un code.' }, { status: 403 });
  if (!session.user.email) return NextResponse.json({ error: 'Votre compte OoStudy n’a pas d’adresse e-mail : ajoutez-en une, puis reconnectez-vous.' }, { status: 400 });
  const p = Corps.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: MESSAGES.invalide }, { status: 400 });

  const { utiliserCode } = await import('@/lib/liaison/store');
  try {
    const r = await utiliserCode({ sub: session.user.sub, email: session.user.email }, p.data.code);
    if (!r.ok) return NextResponse.json({ error: MESSAGES[r.raison] }, { status: 400 });
    return NextResponse.json({ ok: true, eleve: r.studentId });
  } catch (err) {
    console.error('[API /liaison/utiliser]', (err as Error).message);
    return NextResponse.json({ error: 'La liaison a échoué. Réessayez.' }, { status: 500 });
  }
}
