'use client';

import { useRouter } from 'next/navigation';

// Côté parent : retirer le lien avec un enfant.
export function NePlusSuivre({ id }: { id: string }) {
  const router = useRouter();
  const retirer = async () => {
    if (!window.confirm('Ne plus suivre cet élève ? Il faudra un nouveau code pour le relier à nouveau.')) return;
    const r = await fetch(`/api/liaison/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null);
    if (r?.ok) { router.push('/reports'); router.refresh(); } else window.alert('Le retrait a échoué. Réessayez.');
  };
  return <button type="button" onClick={retirer} className="text-red-600 hover:underline">ne plus suivre</button>;
}
