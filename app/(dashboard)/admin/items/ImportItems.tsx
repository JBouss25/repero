'use client';

import { useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface Resultat {
  lignes: number; valides: number; nbErreurs: number; erreurs: { ligne: number; erreurs: string[] }[];
  importe: boolean; crees?: number; ignores?: number; error?: string;
}

export function ImportItems() {
  const champ = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [res, setRes] = useState<Resultat | null>(null);
  const [envoi, setEnvoi] = useState<'verifier' | 'importer' | null>(null);

  const envoyer = async (mode: 'verifier' | 'importer') => {
    if (!fichier) return;
    setEnvoi(mode);
    try {
      const fd = new FormData();
      fd.append('fichier', fichier);
      fd.append('mode', mode);
      const r = await fetch('/api/admin/items/import', { method: 'POST', body: fd });
      const data = await r.json().catch(() => ({ error: 'Réponse illisible du serveur.' }));
      setRes(r.ok ? data : { lignes: 0, valides: 0, nbErreurs: 0, erreurs: [], importe: false, error: data.error || 'L’envoi a échoué.' });
      if (mode === 'importer' && r.ok && data.importe) {
        setFichier(null);
        if (champ.current) champ.current.value = '';
        // Met à jour les compteurs de la page.
        setTimeout(() => window.location.reload(), 1500);
      }
    } finally {
      setEnvoi(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Importer des items</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <ol className="list-decimal list-inside space-y-1 text-gray-700">
          <li>Remplissez le modèle Excel (une ligne par question ; ne renommez pas les colonnes).</li>
          <li>Indiquez la lettre de la bonne réponse dans <code>correct_option</code> : les options sont mélangées pour l&apos;élève.</li>
          <li>Vérifiez le fichier, corrigez les lignes signalées, puis importez.</li>
        </ol>
        <input
          ref={champ} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => { setFichier(e.target.files?.[0] ?? null); setRes(null); }}
          className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-white file:px-3 file:py-1.5"
          aria-label="Fichier Excel des items"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={!fichier || !!envoi} onClick={() => envoyer('verifier')}>
            {envoi === 'verifier' ? 'Vérification…' : 'Vérifier le fichier'}
          </Button>
          <Button type="button" disabled={!fichier || !!envoi || !res || res.nbErreurs > 0 || res.valides === 0 || res.importe} onClick={() => envoyer('importer')}>
            {envoi === 'importer' ? 'Import…' : 'Importer'}
          </Button>
        </div>

        {res && (
          <div role="status" className="space-y-2">
            {res.error ? (
              <p className="text-red-700">{res.error}</p>
            ) : res.importe ? (
              <p className="text-green-700 font-medium">
                ✓ {res.crees} item{(res.crees ?? 0) > 1 ? 's' : ''} importé{(res.crees ?? 0) > 1 ? 's' : ''}
                {res.ignores ? ` · ${res.ignores} déjà présent${res.ignores > 1 ? 's' : ''}, ignoré${res.ignores > 1 ? 's' : ''}` : ''}.
              </p>
            ) : (
              <p>
                {res.lignes} ligne{res.lignes > 1 ? 's' : ''} lue{res.lignes > 1 ? 's' : ''} · <strong className="text-green-700">{res.valides} valide{res.valides > 1 ? 's' : ''}</strong>
                {res.nbErreurs > 0 && <> · <strong className="text-red-700">{res.nbErreurs} en erreur</strong> (rien n&apos;est importé tant qu&apos;il reste des erreurs)</>}
                {res.nbErreurs === 0 && res.valides > 0 && <> · prêt à importer</>}
              </p>
            )}
            {res.erreurs.length > 0 && (
              <ul className="max-h-72 overflow-auto rounded-md border bg-red-50 p-3 space-y-1">
                {res.erreurs.map((e) => (
                  <li key={e.ligne}><strong>Ligne {e.ligne}</strong> : {e.erreurs.join(' ; ')}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
