import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Suivi Repero demandé par NexAI (tableau de bord professeur) : voir lib/nexai/suivi.ts.
// Signé comme /api/interne/nexai : en-têtes x-nexai-date et x-nexai-signature (HMAC de « date.corps »).
export async function POST(req: Request): Promise<Response> {
  const { cleReferentiel } = await import('@/lib/nexai/referentiel');
  const { signatureValide } = await import('@/lib/nexai/priorites');
  const { lireDemande } = await import('@/lib/nexai/suivi');
  const cle = cleReferentiel();
  if (!cle) return NextResponse.json({ error: 'config_error' }, { status: 503 });
  const brut = await req.text();
  if (brut.length > 30000) return NextResponse.json({ error: 'trop_long' }, { status: 413 });
  if (!signatureValide(cle, req.headers.get('x-nexai-date') || '', brut, req.headers.get('x-nexai-signature') || '')) {
    return NextResponse.json({ error: 'signature' }, { status: 401 });
  }
  let corps: unknown;
  try { corps = JSON.parse(brut); } catch { return NextResponse.json({ error: 'bad_request', raison: 'json' }, { status: 400 }); }
  const d = lireDemande(corps);
  if ('raison' in d) return NextResponse.json({ error: 'bad_request', raison: d.raison }, { status: 400 });
  const { resumes, competencesSuivies } = await import('@/lib/nexai/suivi-store');
  try {
    const suivi = await resumes(d.eleves);
    const competences = d.detail ? await competencesSuivies(d.eleves[0]) : undefined;
    return NextResponse.json({ suivi, ...(competences ? { competences } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[API /interne/suivi]', e);
    return NextResponse.json({ error: 'db' }, { status: 500 });
  }
}
