'use client';

import { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Confidence } from '@/lib/engine/types';
import type { SessionItemView, AnswerFeedback } from './types';

interface Props {
  item: SessionItemView;
  /** Envoie la réponse ; renvoie la correction du serveur (ou null en cas d'échec). */
  onAnswer: (rep: { optionId?: string; value?: string; confidence: Confidence; timeMs: number; hintsUsed: number }) => Promise<AnswerFeedback | null>;
  onNext: () => void;
  disabled?: boolean;
}

const RAISONS: Record<string, string> = {
  revision_due: 'Révision',
  fragile_competence: 'Compétence à renforcer',
  calibration: 'Auto-évaluation',
  challenge: 'Défi',
  exam_priority: 'Préparation d’examen',
  nexai_consolider: 'À consolider après la classe',
};
const BLOOM: Record<string, string> = {
  remember: 'Mémoriser', understand: 'Comprendre', apply: 'Appliquer', analyze: 'Analyser', evaluate: 'Évaluer',
};
const CONFIANCES: { id: Confidence; label: string }[] = [
  { id: 'sure', label: 'Sûr(e)' },
  { id: 'hesitant', label: 'Hésitant(e)' },
  { id: 'random', label: 'Au hasard' },
];

export function QuestionCard({ item, onAnswer, onNext, disabled }: Props) {
  const c = item.content;
  const [choix, setChoix] = useState<string | null>(null);
  const [valeur, setValeur] = useState('');
  const [retour, setRetour] = useState<AnswerFeedback | null>(null);
  const [imageKo, setImageKo] = useState(false);
  const [indices, setIndices] = useState<string[]>([]);
  const [indiceKo, setIndiceKo] = useState(false);
  const [indiceEnCours, setIndiceEnCours] = useState(false);
  const debut = useRef(Date.now());
  const suivant = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setChoix(null); setValeur(''); setRetour(null); setImageKo(false); setIndices([]); setIndiceKo(false); debut.current = Date.now();
  }, [item.item.id]);
  useEffect(() => { if (retour) suivant.current?.focus(); }, [retour]);

  const pret = c.numeric ? valeur.trim() !== '' : choix != null;
  const repondre = async (confidence: Confidence) => {
    if (!pret || disabled || retour) return;
    const r = await onAnswer({
      optionId: c.numeric ? undefined : choix ?? undefined,
      value: c.numeric ? valeur : undefined,
      confidence,
      timeMs: Date.now() - debut.current,
      hintsUsed: indices.length,
    });
    if (r) setRetour(r);
  };

  // Indices montrés un par un : chacun réduit un peu ce que la réponse rapporte en maîtrise.
  const nbIndices = c.hintCount ?? 0;
  const demanderIndice = async () => {
    if (indiceEnCours || retour || indices.length >= nbIndices) return;
    setIndiceEnCours(true); setIndiceKo(false);
    try {
      const r = await fetch(`/api/items/${encodeURIComponent(item.item.id)}/hint?n=${indices.length + 1}`);
      const d = await r.json().catch(() => null);
      if (r.ok && typeof d?.texte === 'string') setIndices((l) => [...l, d.texte]); else setIndiceKo(true);
    } catch { setIndiceKo(true); } finally { setIndiceEnCours(false); }
  };

  const etatOption = (id: string) => {
    if (!retour) return choix === id ? 'border-[#0066FF] bg-blue-50 ring-2 ring-[#0066FF]/30' : 'hover:bg-gray-50';
    if (id === retour.correctOptionId) return 'border-green-600 bg-green-50';
    if (id === choix) return 'border-red-500 bg-red-50';
    return 'opacity-60';
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
          <span className="text-[#0066FF] font-semibold">{RAISONS[item.reason] ?? item.reason}</span>
          <span>{item.item.chapter}</span>
          <span>· {item.item.level}</span>
          <span>· {BLOOM[item.item.bloom] ?? item.item.bloom}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-lg leading-relaxed whitespace-pre-line">{c.label}</p>
        {c.imageUrl && !imageKo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.imageUrl} alt="Figure de la question" className="max-h-80 w-auto mx-auto rounded-md border" loading="eager" onError={() => setImageKo(true)} />
        )}
        {c.imageUrl && imageKo && (
          <p className="rounded-md border border-dashed p-3 text-center text-sm text-muted-foreground">La figure de cette question n’a pas pu être chargée.</p>
        )}

        {c.numeric ? (
          <label className="block space-y-1">
            <span className="text-sm text-muted-foreground">Votre réponse (nombre)</span>
            <Input
              inputMode="decimal" autoComplete="off" value={valeur} disabled={!!retour || disabled}
              onChange={(e) => setValeur(e.target.value)} className="max-w-xs text-lg"
              aria-describedby="consigne-confiance"
            />
          </label>
        ) : (
          <div className="grid gap-2" role="radiogroup" aria-label="Choix de réponse">
            {c.options.map((o, i) => (
              <button
                key={o.id} type="button" role="radio" aria-checked={choix === o.id}
                disabled={!!retour || disabled} onClick={() => setChoix(o.id)}
                className={`flex items-start gap-3 rounded-md border px-4 py-3 text-left text-base transition-colors ${etatOption(o.id)}`}
              >
                <span className="font-semibold text-muted-foreground">{String.fromCharCode(65 + i)}.</span>
                <span className="whitespace-pre-line">{o.label}</span>
              </button>
            ))}
          </div>
        )}

        {indices.length > 0 && (
          <ol className="space-y-2" aria-label="Indices">
            {indices.map((t, i) => (
              <li key={i} className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm whitespace-pre-line">
                <span className="font-semibold">Indice {i + 1} : </span>{t}
              </li>
            ))}
          </ol>
        )}
        {!retour && nbIndices > indices.length && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={indiceEnCours || disabled} onClick={demanderIndice}>
              {indices.length ? 'Un autre indice' : 'Voir un indice'} ({indices.length + 1}/{nbIndices})
            </Button>
            {indiceKo && <span className="text-sm text-red-600" role="alert">L’indice n’a pas pu être chargé. Réessayez.</span>}
          </div>
        )}

        {!retour ? (
          <div className="pt-3 border-t space-y-2">
            <p id="consigne-confiance" className="text-sm text-muted-foreground">
              {pret ? 'Validez en indiquant votre niveau de confiance :' : c.numeric ? 'Saisissez votre réponse, puis indiquez votre confiance.' : 'Choisissez une réponse, puis indiquez votre confiance.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {CONFIANCES.map((x) => (
                <Button key={x.id} type="button" variant={x.id === 'sure' ? 'default' : 'secondary'} disabled={!pret || disabled} onClick={() => repondre(x.id)}>
                  {x.label}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className={`rounded-md border p-4 space-y-2 ${retour.correct ? 'border-green-600 bg-green-50' : 'border-red-400 bg-red-50'}`} role="status">
            <p className="font-semibold">{retour.correct ? '✓ Bonne réponse' : '✗ Ce n’est pas la bonne réponse'}</p>
            {!retour.correct && <p>Bonne réponse : <strong>{retour.correctLabel}</strong></p>}
            {retour.chosenErrorType && <p className="text-sm">Piège à éviter : {retour.chosenErrorType}</p>}
            {retour.explanation && <p className="text-sm whitespace-pre-line">{retour.explanation}</p>}
            <Button ref={suivant} type="button" onClick={onNext} className="mt-2">Question suivante</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
