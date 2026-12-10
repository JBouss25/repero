import { notFound } from 'next/navigation';
import { readSession } from '@/lib/oidc/session';
import { compteurs } from '@/lib/items/store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Upload } from 'lucide-react';
import { ImportItems } from './ImportItems';
import { SyncReferentiel } from './SyncReferentiel';
import { compteDeService } from '@/lib/google/drive';

export const dynamic = 'force-dynamic';

export default async function AdminItemsPage() {
  // Réservé aux directions de centre (rôle « school_admin » transmis par auth.oostudy.ma), comme le lien du menu.
  // Les autres comptes connectés reçoivent une page 404 : l'existence de la page n'est pas révélée.
  const session = await readSession();
  if (!session?.user.roles.includes('school_admin')) notFound();

  const { total, jouables, competences } = await compteurs(session.user.tenantId);
  const aCompleter = total - jouables;

  return (
    <div className="p-6 space-y-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <Upload className="h-6 w-6 text-[#0066FF]" />
        Administration des items
      </h1>

      <Card>
        <CardHeader>
          <CardTitle>Banque d&apos;items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-gray-700">
            Items dans la base : <strong className="text-lg text-[#0066FF]">{total}</strong>
            {' '}· proposés aux élèves : <strong>{jouables}</strong>
            {' '}· compétences du référentiel : <strong>{competences}</strong>
          </p>
          <p className="text-sm text-gray-600">
            {competences
              ? 'Référentiel actif : un item dont le code de compétence n’y figure pas est refusé à l’import.'
              : 'Pas de référentiel : remplissez la feuille « Compétences » du modèle pour afficher les intitulés aux élèves et éviter les codes mal tapés.'}
          </p>
          {aCompleter > 0 && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              {aCompleter} item{aCompleter > 1 ? 's' : ''} sans bonne réponse reconnue (anciens imports) : {aCompleter > 1 ? 'ils ne sont' : 'il n’est'} pas
              proposé{aCompleter > 1 ? 's' : ''} aux élèves. Réimportez-{aCompleter > 1 ? 'les' : 'le'} avec la colonne <code>correct_option</code> remplie.
            </p>
          )}
          <SyncReferentiel />
          <a
            href="/modele_import_repero.xlsx"
            download
            className="inline-flex items-center justify-center rounded-md text-sm font-medium border px-4 py-2 hover:bg-gray-50"
          >
            📥 Télécharger le modèle Excel
          </a>
        </CardContent>
      </Card>

      <ImportItems compteDrive={compteDeService()} />
    </div>
  );
}
