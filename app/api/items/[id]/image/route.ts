import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_OCTETS = 5 * 1024 * 1024;

// Figure d'un item stockée dans Google Drive (« drive:ID ») : servie seulement à un utilisateur connecté
// du même centre que l'item ; le navigateur la garde en cache un jour.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { readSession } = await import('@/lib/oidc/session');
  const session = await readSession();
  if (!session) return new NextResponse(null, { status: 401 });

  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse(null, { status: 404 });
  const { prisma } = await import('@/lib/db/client');
  const item = await prisma.item.findFirst({ where: { id, tenantId: session.user.tenantId }, select: { imageUrl: true } });
  const fichier = item?.imageUrl?.startsWith('drive:') ? item.imageUrl.slice(6) : null;
  if (!fichier) return new NextResponse(null, { status: 404 });

  const { lireImage, DriveErreur } = await import('@/lib/google/drive');
  try {
    const img = await lireImage(fichier, MAX_OCTETS);
    return new NextResponse(img.contenu, {
      headers: {
        'Content-Type': img.type,
        'Cache-Control': 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (err) {
    const code = err instanceof DriveErreur ? err.code : 'GOOGLE';
    console.warn('[items/image]', id, code, (err as Error).message);
    return new NextResponse(null, { status: code === 'INTROUVABLE' || code === 'TYPE' ? 404 : 502 });
  }
}
