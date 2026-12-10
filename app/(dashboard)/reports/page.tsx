import Link from 'next/link';
import { notFound } from 'next/navigation';
import { readSession } from '@/lib/oidc/session';
import { prisma } from '@/lib/db/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { intitules } from '@/lib/items/store';
import { cibleRapport } from '@/lib/rapports/cible';
import { enfantsDuParent, parentsDeLEleve, rafraichirEmailParent } from '@/lib/liaison/store';
import { masquerEmail } from '@/lib/liaison/code';
import { LiaisonEleve } from '@/components/liaison/LiaisonEleve';
import { CodeParent } from '@/components/liaison/CodeParent';
import { NePlusSuivre } from '@/components/liaison/NePlusSuivre';

export const dynamic = 'force-dynamic';

const court = (id: string) => `${id.slice(0, 12)}…`;
const jour = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

// Rapport d'un élève : l'élève voit le sien (et relie ses parents par un code) ; un parent voit ses enfants reliés ;
// tuteurs et direction choisissent un élève de leur centre.
export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ eleve?: string }> }) {
  const session = await readSession();
  if (!session) return null;
  const user = session.user;
  const demande = (await searchParams).eleve?.trim() || null;
  const estParent = user.roles.includes('parent');

  const [eleves, enfants] = await Promise.all([
    prisma.mastery.groupBy({
      by: ['studentId'], where: { tenantId: user.tenantId }, _avg: { pMastery: true }, _count: { competenceId: true },
      orderBy: { studentId: 'asc' },
    }),
    estParent ? enfantsDuParent(user.sub) : Promise.resolve([]),
  ]);
  if (estParent) await rafraichirEmailParent(user.sub, user.email);
  const cible = cibleRapport(user, demande, new Set(eleves.map((e) => e.studentId)), enfants);

  if (cible.type === 'interdit') notFound();

  if (cible.type === 'parent_non_relie') {
    return (
      <div className="p-6 max-w-xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold">Rapport de votre enfant</h1>
        <Card>
          <CardHeader><CardTitle>Relier votre compte à celui de votre enfant</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-gray-600">
              Demandez à votre enfant d’ouvrir sa page Rapports dans Repero et de créer un code. Saisissez-le ici :
              vous verrez son rapport et recevrez un résumé chaque lundi.
            </p>
            <CodeParent />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (cible.type === 'choisir_enfant') {
    return (
      <div className="p-6 max-w-xl mx-auto space-y-6">
        <h1 className="text-2xl font-bold">Rapports de vos enfants</h1>
        <Card>
          <CardContent className="pt-6">
            <ul className="divide-y">
              {enfants.map((e, i) => (
                <li key={e.id}>
                  <Link href={`/reports?eleve=${encodeURIComponent(e.studentId)}`} className="block py-3 px-2 rounded-md hover:bg-gray-50">Enfant {i + 1}</Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Relier un autre enfant</CardTitle></CardHeader>
          <CardContent><CodeParent /></CardContent>
        </Card>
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

  const { tenantId, studentId, vue } = cible;
  const [streak, mastery, alerts, parents] = await Promise.all([
    prisma.streak.findUnique({ where: { tenantId_studentId: { tenantId, studentId } } }),
    prisma.mastery.findMany({ where: { tenantId, studentId }, orderBy: { pMastery: 'desc' }, take: 10 }),
    prisma.tutorAlert.count({ where: { tenantId, studentId, resolved: false } }),
    vue === 'eleve' ? parentsDeLEleve(tenantId, studentId) : Promise.resolve([]),
  ]);
  const noms = await intitules(tenantId, mastery.map((m) => m.competenceId));
  const lien = vue === 'parent' ? enfants.find((e) => e.studentId === studentId) : undefined;
  const titre = vue === 'eleve' ? 'Mon rapport' : vue === 'parent' ? 'Rapport de votre enfant' : 'Rapport de l’élève';

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">📊 {titre}</h1>
      {vue === 'personnel' && (
        <p className="text-gray-500">
          Élève : <span className="font-mono text-xs">{court(studentId)}</span> · <Link href="/reports" className="text-blue-600 hover:underline">changer d’élève</Link>
        </p>
      )}
      {vue === 'parent' && (
        <p className="text-sm text-gray-500">
          {enfants.length > 1 && <><Link href="/reports?eleve=" className="text-blue-600 hover:underline">vos enfants</Link> · </>}
          {lien && <NePlusSuivre id={lien.id} />}
        </p>
      )}

      {mastery.length === 0 ? (
        <p className="text-gray-500">Pas encore de données : les progrès s’afficheront après les premières séances.</p>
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
            {vue !== 'eleve' && (
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-500">Points à surveiller</CardTitle></CardHeader>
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

      {vue === 'parent' && (
        <Card>
          <CardHeader><CardTitle>Relier un autre enfant</CardTitle></CardHeader>
          <CardContent><CodeParent /></CardContent>
        </Card>
      )}

      {vue === 'eleve' && (
        <Card>
          <CardHeader><CardTitle>Mes parents</CardTitle></CardHeader>
          <CardContent>
            <LiaisonEleve parents={parents.map((p) => ({ id: p.id, email: masquerEmail(p.parentEmail), depuis: jour(p.createdAt) }))} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
