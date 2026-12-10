import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Synchronise le référentiel de NexAI dans le centre de la direction connectée (rôle « school_admin ») :
// ajoute les compétences manquantes et met à jour les intitulés. Rien n'est supprimé.
export async function POST(): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!session.user.roles.includes('school_admin')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const { chargerReferentiel, ReferentielErreur } = await import('@/lib/nexai/referentiel');
  const { enregistrerCompetences } = await import('@/lib/items/store');
  try {
    const { competences, ignorees } = await chargerReferentiel();
    const n = competences.length ? await enregistrerCompetences(session.user.tenantId, competences) : 0;
    return NextResponse.json({ synchronisees: n, ignorees });
  } catch (e) {
    if (e instanceof ReferentielErreur) return NextResponse.json({ error: e.message }, { status: 502 });
    console.error('[API /admin/referentiel-nexai]', e);
    return NextResponse.json({ error: 'Synchronisation impossible. Réessayez.' }, { status: 500 });
  }
}
