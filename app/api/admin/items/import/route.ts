import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Envoi depuis l'ordinateur : limite des requêtes Vercel (4,5 Mo). Google Drive : classeur jusqu'à 10 Mo.
const MAX_ENVOI = 4 * 1024 * 1024, MAX_OCTETS = 10 * 1024 * 1024;

// Import du modèle Excel (fichier envoyé ou Google Sheets partagé) par une direction de centre (rôle « school_admin »), dans son propre centre.
// « mode=verifier » analyse sans rien enregistrer ; « mode=importer » n'enregistre que si aucune ligne n'est en erreur.
export async function POST(req: Request): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!session.user.roles.includes('school_admin')) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const f = form?.get('fichier');
  const lien = String(form?.get('lienDrive') ?? '').trim();
  const mode = form?.get('mode') === 'importer' ? 'importer' : 'verifier';

  // Source : fichier envoyé depuis l'ordinateur, ou classeur partagé dans Google Drive.
  let contenu: Uint8Array;
  if (lien) {
    const { idDrive, lireClasseur, DriveErreur } = await import('@/lib/google/drive');
    const id = idDrive(lien);
    if (!id) return NextResponse.json({ error: 'Lien Google Drive non reconnu : copiez le lien du classeur (Partager > Copier le lien).' }, { status: 400 });
    try { contenu = (await lireClasseur(id, MAX_OCTETS)).contenu; }
    catch (err) {
      if (err instanceof DriveErreur) return NextResponse.json({ error: err.message }, { status: err.code === 'NON_CONFIGURE' ? 503 : 400 });
      console.error('[API /admin/items/import] Drive', err);
      return NextResponse.json({ error: `Lecture Google Drive impossible (${(err as Error)?.name ?? 'erreur'}). Réessayez ; si cela persiste, vérifiez les variables GOOGLE_SA_EMAIL et GOOGLE_SA_PRIVATE_KEY dans Vercel.` }, { status: 502 });
    }
  } else {
    if (!(f instanceof File)) return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
    if (f.size > MAX_ENVOI) return NextResponse.json({ error: 'Fichier trop lourd (4 Mo au plus) : découpez-le, ou importez-le depuis Google Drive.' }, { status: 413 });
    if (!/\.xlsx$/i.test(f.name)) return NextResponse.json({ error: 'Envoyez un fichier Excel .xlsx (modèle Repero).' }, { status: 400 });
    contenu = new Uint8Array(await f.arrayBuffer());
  }

  const { analyserClasseur } = await import('@/lib/items/excel');
  let a;
  try { a = analyserClasseur(contenu); }
  catch { return NextResponse.json({ error: 'Le classeur n’a pas pu être lu : est-ce bien le modèle Repero ?' }, { status: 400 }); }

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
