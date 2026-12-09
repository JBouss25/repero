import { NextResponse } from 'next/server';
import type { ErreurLigne } from '@/lib/items/excel';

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

  // Référentiel facultatif : dès que le fichier ou le centre en a un, chaque item doit utiliser un code connu.
  const { importerItems, codesCompetences, enregistrerCompetences } = await import('@/lib/items/store');
  const { verifierCodes } = await import('@/lib/items/competences');
  let connus: Set<string>;
  try { connus = new Set([...(await codesCompetences(session.user.tenantId)), ...a.competences.map((c) => c.code)]); }
  catch (err) {
    console.error('[API /admin/items/import] référentiel', (err as Error).message);
    return NextResponse.json({ error: 'Le référentiel de compétences n’a pas pu être lu. Réessayez.' }, { status: 500 });
  }
  const erreurs: ErreurLigne[] = [...a.erreurs, ...verifierCodes(a.items.map((it, k) => ({ competenceId: it.competenceId, ligne: a.lignesItems[k] })), connus)];
  const invalides = new Set(erreurs.filter((e) => !e.feuille).map((e) => e.ligne)).size;
  const resume = {
    lignes: a.lignes, valides: a.lignes - invalides, competences: a.competences.length,
    erreurs: erreurs.slice(0, 200), nbErreurs: erreurs.length,
  };
  if (mode === 'verifier' || erreurs.length || (!a.items.length && !a.competences.length)) return NextResponse.json({ ...resume, importe: false });

  try {
    const competencesEnregistrees = await enregistrerCompetences(session.user.tenantId, a.competences);
    const r = a.items.length ? await importerItems(session.user.tenantId, a.items) : { crees: 0, ignores: 0 };
    return NextResponse.json({ ...resume, importe: true, ...r, competencesEnregistrees });
  } catch (err) {
    console.error('[API /admin/items/import]', (err as Error).message);
    return NextResponse.json({ error: 'L’enregistrement a échoué. Réessayez.' }, { status: 500 });
  }
}
