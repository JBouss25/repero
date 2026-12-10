'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export interface ParentAffiche { id: string; email: string; depuis: string }

// Côté élève : créer un code pour un parent, voir les parents reliés, en retirer un.
export function LiaisonEleve({ parents }: { parents: ParentAffiche[] }) {
  const router = useRouter();
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const creer = async () => {
    setOccupe(true); setErreur(null);
    try {
      const r = await fetch('/api/liaison/code', { method: 'POST' });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.code) setCode(d); else setErreur('Le code n’a pas pu être créé. Réessayez.');
    } catch { setErreur('Connexion impossible. Réessayez.'); } finally { setOccupe(false); }
  };
  const retirer = async (id: string) => {
    if (!window.confirm('Retirer ce parent ? Il ne verra plus votre rapport.')) return;
    setOccupe(true); setErreur(null);
    try {
      const r = await fetch(`/api/liaison/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (r.ok) router.refresh(); else setErreur('Le retrait a échoué. Réessayez.');
    } catch { setErreur('Connexion impossible. Réessayez.'); } finally { setOccupe(false); }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Créez un code et donnez-le à votre parent : il le saisit dans sa page Rapports, avec son propre compte OoStudy.
        Il verra alors votre rapport et recevra un résumé chaque lundi. Le code sert une seule fois et reste valable 72 heures.
      </p>
      {code ? (
        <div className="rounded-md border-2 border-dashed border-[#0066FF] p-4 text-center space-y-1" role="status">
          <p className="text-sm text-gray-600">Code à donner à votre parent</p>
          <p className="text-3xl font-mono font-bold tracking-widest">{code.code}</p>
          <p className="text-xs text-gray-500">Valable jusqu’au {new Date(code.expiresAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
        </div>
      ) : null}
      <Button type="button" onClick={creer} disabled={occupe}>{code ? 'Créer un autre code' : 'Créer un code pour un parent'}</Button>
      {erreur && <p className="text-sm text-red-600" role="alert">{erreur}</p>}
      {parents.length > 0 && (
        <div>
          <p className="text-sm font-medium mb-2">Parents reliés</p>
          <ul className="divide-y rounded-md border">
            {parents.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>{p.email} <span className="text-gray-500">· depuis le {p.depuis}</span></span>
                <Button type="button" variant="outline" size="sm" disabled={occupe} onClick={() => retirer(p.id)}>Retirer</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
