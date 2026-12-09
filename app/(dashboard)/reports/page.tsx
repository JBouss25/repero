import Link from 'next/link';
import { notFound } from 'next/navigation';
import { readSession } from '@/lib/oidc/session';
import { prisma } from '@/lib/db/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { intitules } from '@/lib/items/store';
import { cibleRapport } from '@/lib/rapports/cible';

export const dynamic = 'force-dynamic';

const court = (id: string) => `${id.slice(0, 12)}…`;

// Rapport d'un élève : l'élève voit le sien ; tuteurs et direction choisissent un élève de leur centre.
// Un parent ne voit rien tant que son compte n'est pas relié à son enfant (lien absent de Repero pour l'instant).
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ eleve?: string }> }) {
  const session = await readSession();
  if (!session) return null;
  const tenantId = session.user.tenantId;
  const demande = (await searchParams).eleve?.trim() || null;

  const eleves = await prisma.mastery.groupBy({
    by: ['studentId'], where: { tenantId }, _avg: { pMastery: true }, _count: { competenceId: true },
    orderBy: { studentId: 'asc' },
  });
  const cible = cibleRapport(session.user, demande, new Set(eleves.map((e) => e.studentId)));

  if (cible.type === 'interdit') notFound();

  if (cible.type === 'parent_non_relie') {
    return (
      <div className="p-6 max-w-xl mx-auto text-center space-y-3">
        <h1 className="text-2xl font-bold">Rapport de votre enfant</h1>
        <p className="text-gray-600">
          Votre compte n’est pas encore relié à celui de votre enfant. Le rapport s’affichera ici dès que son établissement aura fait le lien.
        </p>
      </div>
    );
  }

  if (cible.type === 'choisir') {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold">📊 Rapports des élèves</h1>
        {demande && <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">Cet élève n’a pas de données dans votre centre.</p>}
        <Card>
          <CardHeader><CardTitle>Choisissez un élève</CardTitle></CardHeader>
          <CardContent>
            {eleves.length === 0 ? (
              <p className="text-gray-500">Aucun élève n’a encore de données dans votre centre.</p>
            ) : (
              <ul className="divide-y">
                {eleves.map((e) => (
                  <li key={e.studentId}>
                    <Link href={`/reports?eleve=${encodeURIComponent(e.studentId)}`} className="flex justify-between gap-4 py-3 hover:bg-gray-50 px-2 rounded-md">
                      <span className="font-mono text-xs">{court(e.studentId)}</span>
                      <span className="text-sm text-gray-600">
                        {e._count.competenceId} compétence{e._count.competenceId > 1 ? 's' : ''} · maîtrise moyenne {Math.round((e._avg.pMastery ?? 0) * 100)} %
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const studentId = cible.studentId;
  const [streak, mastery, alerts] = await Promise.all([
    prisma.streak.findUnique({ where: { tenantId_studentId: { tenantId, studentId } } }),
    prisma.mastery.findMany({ where: { tenantId, studentId }, orderBy: { pMastery: 'desc' }, take: 10 }),
    prisma.tutorAlert.count({ where: { tenantId, studentId, resolved: false } }),
  ]);
  const noms = await intitules(tenantId, mastery.map((m) => m.competenceId));

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">📊 {cible.personnel ? 'Rapport de l’élève' : 'Mon rapport'}</h1>
      {cible.personnel && (
        <p className="text-gray-500">
          Élève : <span className="font-mono text-xs">{court(studentId)}</span> · <Link href="/reports" className="text-blue-600 hover:underline">changer d’élève</Link>
        </p>
      )}

      {mastery.length === 0 ? (
        <p className="text-gray-500">Pas encore de données : faites une séance pour voir les progrès.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-500">Assiduité</CardTitle></CardHeader>
              <CardContent><p className="text-3xl font-bold text-orange-500">🔥 {streak?.current || 0} jour{(streak?.current || 0) > 1 ? 's' : ''}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-500">Compétences suivies</CardTitle></CardHeader>
              <CardContent><p className="text-3xl font-bold text-blue-600">{mastery.length}</p></CardContent>
            </Card>
            {cible.personnel && (
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-500">Alertes</CardTitle></CardHeader>
                <CardContent><p className="text-3xl font-bold text-red-500">{alerts}</p></CardContent>
              </Card>
            )}
          </div>

          <Card>
            <CardHeader><CardTitle>Compétences</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {mastery.map((m) => (
                <div key={m.competenceId}>
                  <div className="flex justify-between text-sm mb-1">
                    <span title={m.competenceId}>{noms.get(m.competenceId) ?? m.competenceId}</span>
                    <span className="font-semibold">{Math.round(m.pMastery * 100)} %{m.mastered ? ' · acquise' : ''}</span>
                  </div>
                  <Progress value={m.pMastery * 100} className="h-2" />
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
