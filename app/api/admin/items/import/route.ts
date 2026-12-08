import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_OCTETS = 5 * 1024 * 1024;

// Import du modèle Excel par une direction de centre (rôle « school_admin »), dans son propre centre.
// « mode=verifier » analyse sans rien enregistrer ; « mode=importer » n'enregistre que si aucune ligne n'est en erreur.
export async function POST(req: Request): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!session.user.roles.includes('school_admin')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const f = form?.get('fichier');
  const mode = form?.get('mode') === 'importer' ? 'importer' : 'verifier';
  if (!(f instanceof File)) return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
  if (f.size > MAX_OCTETS) return NextResponse.json({ error: 'Fichier trop lourd (5 Mo au plus).' }, { status: 413 });
  if (!/\.xlsx$/i.test(f.name)) return NextResponse.json({ error: 'Envoyez un fichier Excel .xlsx (modèle Repero).' }, { status: 400 });

  const { analyserClasseur } = await import('@/lib/items/excel');
  let a;
  try { a = analyserClasseur(new Uint8Array(await f.arrayBuffer())); }
  catch { return NextResponse.json({ error: 'Le fichier n’a pas pu être lu : est-ce bien un classeur Excel ?' }, { status: 400 }); }

  const resume = { lignes: a.lignes, valides: a.items.length, erreurs: a.erreurs.slice(0, 200), nbErreurs: a.erreurs.length };
  if (mode === 'verifier' || a.erreurs.length || !a.items.length) return NextResponse.json({ ...resume, importe: false });

  const { importerItems } = await import('@/lib/items/store');
  try {
    const r = await importerItems(session.user.tenantId, a.items);
    return NextResponse.json({ ...resume, importe: true, ...r });
  } catch (err) {
    console.error('[API /admin/items/import]', (err as Error).message);
    return NextResponse.json({ error: 'L’enregistrement a échoué. Réessayez.' }, { status: 500 });
  }
}
