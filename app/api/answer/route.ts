import { NextResponse } from 'next/server';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// La justesse de la réponse est décidée ici, à partir de la base : le navigateur n'envoie que le choix de l'élève.
const Corps = z.object({
  itemId: z.string().uuid(),
  optionId: z.string().uuid().nullish(),
  value: z.union([z.string().max(40), z.number()]).nullish(),
  timeMs: z.number().int().min(0).max(3_600_000),
  hintsUsed: z.number().int().min(0).max(20).default(0),
  confidence: z.enum(['sure', 'hesitant', 'random']),
});

export async function POST(req: Request): Promise<Response> {
  // Import dynamique : évite l'évaluation du module au build
  const { readSession } = await import('@/lib/oidc/session');
  const { processAnswer } = await import('@/lib/services/answer-service');
  const { corrigerReponse } = await import('@/lib/items/store');

  const session = await readSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const parsed = Corps.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
  const b = parsed.data;

  try {
    const c = await corrigerReponse(session.user.tenantId, b.itemId, { optionId: b.optionId, value: b.value });
    if (!c.ok) return NextResponse.json({ error: c.code }, { status: c.code === 'NOT_FOUND' ? 404 : 409 });
    const result = await processAnswer(session.user.tenantId, session.user.sub, {
      itemId: b.itemId, correct: c.verdict.correct, timeMs: b.timeMs, targetTimeMs: c.targetTimeS * 1000,
      hintsUsed: Math.min(b.hintsUsed, c.hintCount), confidence: b.confidence, at: Date.now(),
    });
    return NextResponse.json({
      ok: true,
      ...c.verdict,
      nextReview: { dueAt: result.nextReview.dueAt, stabilityDays: result.nextReview.stabilityDays },
      nextMastery: { pMastery: result.nextMastery.pMastery, mastered: result.nextMastery.mastered },
    });
  } catch (err) {
    console.error('[API /answer]', (err as Error).message);
    return NextResponse.json({ error: 'SERVER_ERROR' }, { status: 500 });
  }
}
