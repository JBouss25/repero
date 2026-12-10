import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Résultats par compétence envoyés par NexAI (oostudy.ma) après une correction : voir lib/nexai/priorites.ts.
// En-têtes x-nexai-date (secondes unix) et x-nexai-signature (HMAC-SHA256 hex de « date.corps »).
export async function POST(req: Request): Promise<Response> {
  const { cleReferentiel } = await import('@/lib/nexai/referentiel');
  const { signatureValide, lireMessage } = await import('@/lib/nexai/priorites');
  const cle = cleReferentiel();
  if (!cle) return NextResponse.json({ error: 'config_error' }, { status: 503 });
  const brut = await req.text();
  if (brut.length > 8000) return NextResponse.json({ error: 'trop_long' }, { status: 413 });
  if (!signatureValide(cle, req.headers.get('x-nexai-date') || '', brut, req.headers.get('x-nexai-signature') || '')) {
    return NextResponse.json({ error: 'signature' }, { status: 401 });
  }
  let corps: unknown;
  try { corps = JSON.parse(brut); } catch { return NextResponse.json({ error: 'bad_request', raison: 'json' }, { status: 400 }); }
  const m = lireMessage(corps);
  if ('raison' in m) return NextResponse.json({ error: 'bad_request', raison: m.raison }, { status: 400 });
  const { appliquerResultats } = await import('@/lib/nexai/priorites-store');
  try {
    return NextResponse.json({ ok: true, ...(await appliquerResultats(m)) });
  } catch (e) {
    console.error('[API /interne/nexai]', e);
    return NextResponse.json({ error: 'db' }, { status: 500 });
  }
}
