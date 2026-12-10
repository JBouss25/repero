// Étape 2 de la collaboration NexAI → Repero : quand un professeur corrige dans NexAI un exercice et évalue des
// compétences, NexAI envoie à Repero { eleve: sub OoStudy, resultats: [{ code, score sur 20 }] }, signé (HMAC-SHA256
// de « date.corps » avec REFERENTIEL_CLE_REPERO, la clé de liaison NexAI ↔ Repero).
//  - note < 12/20 : la compétence passe en tête de la phase « compétence à renforcer » pendant 14 jours ;
//  - note ≥ 12/20 : la priorité est levée.
// Aucun nom, aucune copie, aucun texte : un identifiant d'élève, des codes de compétence et des notes.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { CODE } from '@/lib/items/competences';

export const SEUIL_CONSOLIDER = 12;
export const DUREE_PRIORITE_MS = 14 * 86400_000;
const DELAI_S = 300;

export type ResultatNexai = { code: string; score: number };
export type MessageNexai = { eleve: string; resultats: ResultatNexai[] };

const meme = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export function signer(cle: string, date: string, corps: string): string {
  return createHmac('sha256', cle).update(`${date}.${corps}`).digest('hex');
}

export function signatureValide(cle: string, date: string, corps: string, signature: string, maintenant = Date.now()): boolean {
  if (!/^\d{10}$/.test(date) || !/^[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(maintenant / 1000 - Number(date)) > DELAI_S) return false;
  return meme(signature, signer(cle, date, corps));
}

/** Valide le corps reçu ; renvoie le message ou la raison du refus. */
export function lireMessage(corps: unknown): MessageNexai | { raison: string } {
  const c = corps as { eleve?: unknown; resultats?: unknown };
  if (typeof c?.eleve !== 'string' || !/^[A-Za-z0-9_|.:-]{3,128}$/.test(c.eleve)) return { raison: 'eleve' };
  if (!Array.isArray(c.resultats) || !c.resultats.length || c.resultats.length > 50) return { raison: 'resultats' };
  const resultats: ResultatNexai[] = [];
  for (const r of c.resultats as Record<string, unknown>[]) {
    if (typeof r?.code !== 'string' || !CODE.test(r.code)) return { raison: 'code' };
    if (typeof r.score !== 'number' || !Number.isFinite(r.score) || r.score < 0 || r.score > 20) return { raison: 'score' };
    resultats.push({ code: r.code, score: r.score });
  }
  return { eleve: c.eleve, resultats };
}

/** Ce que Repero fait de chaque résultat. */
export const aConsolider = (score: number) => score < SEUIL_CONSOLIDER;
