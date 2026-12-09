'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { QuestionCard } from '@/components/session/QuestionCard';
import { Progress } from '@/components/ui/progress';
import type { Confidence } from '@/lib/engine/types';
import type { AnswerFeedback, SessionView } from '@/components/session/types';

export default function SessionPage() {
  const router = useRouter();
  const [session, setSession] = useState<SessionView | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [bonnes, setBonnes] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/session/compose', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data: SessionView) => setSession(data))
      .catch(() => setError('La séance n’a pas pu être préparée. Réessayez dans un instant.'));
  }, []);

  const handleAnswer = useCallback(
    async (rep: { optionId?: string; value?: string; confidence: Confidence; timeMs: number; hintsUsed: number }): Promise<AnswerFeedback | null> => {
      if (!session) return null;
      const current = session.items[currentIdx];
      setLoading(true);
      setError(null);
      try {
        const r = await fetch('/api/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: current.item.id, optionId: rep.optionId, value: rep.value, timeMs: rep.timeMs, hintsUsed: rep.hintsUsed, confidence: rep.confidence }),
        });
        const data = await r.json().catch(() => null);
        if (!r.ok || !data?.ok) { setError('Votre réponse n’a pas pu être enregistrée. Réessayez.'); return null; }
        if (data.correct) setBonnes((n) => n + 1);
        return data as AnswerFeedback;
      } catch {
        setError('Connexion impossible : vérifiez votre réseau et réessayez.');
        return null;
      } finally {
        setLoading(false);
      }
    },
    [session, currentIdx],
  );

  if (!session) return <div className="p-8 text-center">{error ?? 'Préparation de votre séance…'}</div>;

  const total = session.items.length;
  if (total === 0) {
    return (
      <div className="p-8 text-center space-y-4 max-w-lg mx-auto">
        <h1 className="text-2xl font-bold">Pas de question disponible pour l’instant</h1>
        <p className="text-muted-foreground">La banque de questions de votre établissement est en cours de préparation. Revenez bientôt !</p>
        <button onClick={() => router.push('/dashboard')} className="text-blue-600 hover:underline">Retour au tableau de bord</button>
      </div>
    );
  }
  const done = currentIdx >= total;
  const progress = Math.round((currentIdx / total) * 100);

  if (done) {
    return (
      <div className="p-8 text-center space-y-4">
        <h1 className="text-3xl font-bold">Séance terminée 🎉</h1>
        <p className="text-muted-foreground">{bonnes} bonne{bonnes > 1 ? 's' : ''} réponse{bonnes > 1 ? 's' : ''} sur {total}</p>
        <button onClick={() => router.push('/dashboard')} className="text-blue-600 hover:underline">Retour au tableau de bord</button>
      </div>
    );
  }

  const current = session.items[currentIdx];

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto">
      <div className="mb-6">
        <div className="flex justify-between text-sm mb-2">
          <span className="font-medium">Question {currentIdx + 1} / {total}</span>
          <span className="text-muted-foreground">{progress} %</span>
        </div>
        <Progress value={progress} />
      </div>
      {error && <p className="mb-4 text-center text-sm text-red-600" role="alert">{error}</p>}
      <QuestionCard item={current} onAnswer={handleAnswer} onNext={() => setCurrentIdx((i) => i + 1)} disabled={loading} />
    </div>
  );
}
