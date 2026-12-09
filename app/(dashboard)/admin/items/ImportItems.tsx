'use client';

import { useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface Resultat {
  lignes: number; valides: number; nbErreurs: number; erreurs: { feuille?: string; ligne: number; erreurs: string[] }[];
  importe: boolean; crees?: number; ignores?: number; error?: string; competences?: number; competencesEnregistrees?: number;
}

export function ImportItems({ compteDrive }: { compteDrive: string | null }) {
  const [source, setSource] = useState<'fichier' | 'drive'>('drive');
  const [lien, setLien] = useState('');
  const champ = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [res, setRes] = useState<Resultat | null>(null);
  const [envoi, setEnvoi] = useState<'verifier' | 'importer' | null>(null);

  const envoyer = async (mode: 'verifier' | 'importer') => {
    if (source === 'fichier' ? !fichier : !lien.trim()) return;
    setEnvoi(mode);
    try {
      const fd = new FormData();
      if (source === 'fichier' && fichier) fd.append('fichier', fichier); else fd.append('lienDrive', lien.trim());
      fd.append('mode', mode);
      const r = await fetch('/api/admin/items/import', { method: 'POST', body: fd });
      const data = await r.json().catch(() => ({ error: 'Réponse illisible du serveur.' }));
      setRes(r.ok ? data : { lignes: 0, valides: 0, nbErreurs: 0, erreurs: [], importe: false, error: data.error || 'L’envoi a échoué.' });
      if (mode === 'importer' && r.ok && data.importe) {
        setFichier(null); setLien('');
        if (champ.current) champ.current.value = '';
        // Met à jour les compteurs de la page.
        setTimeout(() => window.location.reload(), 1500);
      }
    } finally {
      setEnvoi(null);
    }
  };

  const pret = source === 'fichier' ? !!fichier : !!compteDrive && !!lien.trim();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Importer des items</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="inline-flex w-fit rounded-md border p-0.5" role="tablist" aria-label="Source du classeur">
          {([['drive', 'Depuis Google Drive'], ['fichier', 'Depuis l’ordinateur']] as const).map(([k, t]) => (
            <button key={k} type="button" role="tab" aria-selected={source === k} onClick={() => { setSource(k); setRes(null); }}
              className={`rounded px-3 py-1.5 font-medium ${source === k ? 'bg-[#0066FF] text-white' : 'text-gray-700 hover:bg-gray-50'}`}>{t}</button>
          ))}
        </div>

        {source === 'drive' ? (
          compteDrive ? (
            <div className="space-y-3">
              <ol className="list-decimal list-inside space-y-1 text-gray-700">
                <li>Dans Google Drive, ouvrez le classeur des items (Google Sheets, ou fichier .xlsx déposé dans Drive).</li>
                <li>
                  Partagez-le avec <code className="select-all rounded bg-gray-100 px-1">{compteDrive}</code> en tant que <strong>Lecteur</strong>,
                  ainsi que le dossier des figures. Le fichier n&apos;a pas besoin d&apos;être public.
                </li>
                <li>Copiez le lien du classeur (Partager &gt; Copier le lien) et collez-le ci-dessous.</li>
              </ol>
              <input
                type="url" value={lien} onChange={(e) => { setLien(e.target.value); setRes(null); }} placeholder="https://docs.google.com/spreadsheets/d/…"
                className="block w-full rounded-md border px-3 py-2" aria-label="Lien Google Drive du classeur"
              />
              <p className="text-xs text-gray-500">
                Figures : dans la colonne <code>image_url</code>, collez le lien Google Drive de l&apos;image (PNG, JPEG, WebP ou GIF, 5 Mo au plus).
              </p>
            </div>
          ) : (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
              Google Drive n&apos;est pas encore relié à Repero (variables <code>GOOGLE_SA_EMAIL</code> et <code>GOOGLE_SA_PRIVATE_KEY</code> dans Vercel).
              En attendant, importez le fichier depuis l&apos;ordinateur.
            </p>
          )
        ) : (
          <>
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
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={!pret || !!envoi} onClick={() => envoyer('verifier')}>
            {envoi === 'verifier' ? 'Vérification…' : 'Vérifier le fichier'}
          </Button>
          <Button type="button" disabled={!pret || !!envoi || !res || res.nbErreurs > 0 || (res.valides === 0 && !res.competences) || res.importe} onClick={() => envoyer('importer')}>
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
                {res.ignores ? ` · ${res.ignores} déjà présent${res.ignores > 1 ? 's' : ''}, ignoré${res.ignores > 1 ? 's' : ''}` : ''}
                {res.competencesEnregistrees ? ` · ${res.competencesEnregistrees} compétence${res.competencesEnregistrees > 1 ? 's' : ''} enregistrée${res.competencesEnregistrees > 1 ? 's' : ''}` : ''}.
              </p>
            ) : (
              <p>
                {res.lignes} ligne{res.lignes > 1 ? 's' : ''} lue{res.lignes > 1 ? 's' : ''} · <strong className="text-green-700">{res.valides} valide{res.valides > 1 ? 's' : ''}</strong>
                {res.competences ? <> · {res.competences} compétence{res.competences > 1 ? 's' : ''} dans la feuille Compétences</> : null}
                {res.nbErreurs > 0 && <> · <strong className="text-red-700">{res.nbErreurs} en erreur</strong> (rien n&apos;est importé tant qu&apos;il reste des erreurs)</>}
                {res.nbErreurs === 0 && (res.valides > 0 || (res.competences ?? 0) > 0) && <> · prêt à importer</>}
              </p>
            )}
            {res.erreurs.length > 0 && (
              <ul className="max-h-72 overflow-auto rounded-md border bg-red-50 p-3 space-y-1">
                {res.erreurs.map((e, k) => (
                  <li key={k}><strong>{e.feuille ? `${e.feuille}, ligne ${e.ligne}` : `Ligne ${e.ligne}`}</strong> : {e.erreurs.join(' ; ')}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
