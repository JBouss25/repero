'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

// Côté parent : saisir le code donné par l'enfant.
export function CodeParent() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || occupe) return;
    setOccupe(true); setErreur(null);
    try {
      const r = await fetch('/api/liaison/utiliser', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.eleve) { router.push(`/reports?eleve=${encodeURIComponent(d.eleve)}`); router.refresh(); }
      else setErreur(d?.error ?? 'La liaison a échoué. Réessayez.');
    } catch { setErreur('Connexion impossible. Réessayez.'); } finally { setOccupe(false); }
  };

  return (
    <form onSubmit={envoyer} className="space-y-2">
      <label className="block text-sm font-medium" htmlFor="code-liaison">Code donné par votre enfant</label>
      <div className="flex flex-wrap gap-2">
        <Input id="code-liaison" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-2345" autoComplete="off"
          className="max-w-[14rem] font-mono uppercase tracking-widest" maxLength={12} aria-describedby={erreur ? 'erreur-liaison' : undefined} />
        <Button type="submit" disabled={occupe || !code.trim()}>Relier</Button>
      </div>
      {erreur && <p id="erreur-liaison" className="text-sm text-red-600" role="alert">{erreur}</p>}
    </form>
  );
}
