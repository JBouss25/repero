'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

// Bouton « Synchroniser le référentiel NexAI » : les compétences de NexAI (avec leur code commun) rejoignent le
// référentiel du centre, pour que les items Repero utilisent les mêmes codes que les exercices NexAI.
export function SyncReferentiel() {
  const [etat, setEtat] = useState<{ ok?: string; erreur?: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const synchroniser = async () => {
    setEnvoi(true); setEtat(null);
    try {
      const r = await fetch('/api/admin/referentiel-nexai', { method: 'POST' });
      const d = await r.json().catch(() => ({ error: 'Réponse illisible du serveur.' }));
      if (!r.ok) { setEtat({ erreur: d.error || 'La synchronisation a échoué.' }); return; }
      setEtat({ ok: `${d.synchronisees} compétence${d.synchronisees > 1 ? 's' : ''} de NexAI dans votre référentiel${d.ignorees ? ` (${d.ignorees} ignorée${d.ignorees > 1 ? 's' : ''} : code invalide ou en double)` : ''}.` });
      setTimeout(() => window.location.reload(), 1500);
    } finally { setEnvoi(false); }
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" onClick={synchroniser} disabled={envoi}>
        {envoi ? 'Synchronisation…' : '🔗 Synchroniser le référentiel NexAI'}
      </Button>
      <p className="text-xs text-gray-500">Ajoute les compétences de NexAI avec leur code (ex. MATHS-LYC-FACTORISATION) : utilisez ces codes dans la colonne competence_id de vos items. Rien n’est supprimé.</p>
      {etat?.ok && <p className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">{etat.ok}</p>}
      {etat?.erreur && <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900" role="alert">{etat.erreur}</p>}
    </div>
  );
}
