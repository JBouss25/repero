// lib/etincelles/repero.ts
// Étincelles : Repero signale à oostudy.ma un fait important sur la routine d'un élève ; Carnet l'affiche ensuite à la
// direction et aux parents, seulement si l'accord a été donné dans Carnet (sinon oostudy.ma n'enregistre rien).
// Protocole : docs/etincelles.md du dépôt oostudy-ma.
//
// Variables Vercel (projet Repero) :
//   ETINCELLE_SECRET_REPERO  même valeur que dans le projet oostudy-ma (signature des envois)
//   ETINCELLE_EMPREINTE      même valeur que dans les projets Carnet et ooGlish ; jamais chez oostudy.ma
//   ETINCELLE_URL            facultatif, https://www.oostudy.ma par défaut
// Sans elles, rien n'est envoyé.
//
// L'élève n'est désigné que par HMAC-SHA256(ETINCELLE_EMPREINTE, sub) : jamais de nom, de note ni de réponse.
import { createHash, createHmac } from 'crypto';

export const PAUSE_MIN_JOURS = 7;
export const PAUSE_MAX_JOURS = 30;
export const SERIE_MIN_AVANT_PAUSE = 3; // une vraie routine (3 jours d'affilée au moins) avant la pause
export const PALIERS = [7, 14, 30, 60, 100] as const;
const JOUR = 86400e3;

export type Etincelle = {
  id: string;
  type: 'risque_decrochage' | 'progres';
  niveau: 'info' | 'attention';
  resume: string;
  survenu_le: string;
  lien: string;
};
export type Serie = { studentId: string; current: number; longest: number; lastActiveAt: Date | null };
export type Resultat = 'garde' | 'sans_accord' | 'double' | 'config' | 'erreur';

function secret(nom: string): string | null {
  const v = String(process.env[nom] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2');
  return v.length >= 32 ? v : null;
}
const base = () => String(process.env.ETINCELLE_URL || 'https://www.oostudy.ma').replace(/\/+$/, '');
const LIEN = 'https://repero.oostudy.ma/reports';

export const etincellesActives = () => !!(secret('ETINCELLE_SECRET_REPERO') && secret('ETINCELLE_EMPREINTE'));

/** Empreinte d'un compte OoStudy (identique à celle de Carnet et d'ooGlish). */
export function empreinte(sub: string, cle = secret('ETINCELLE_EMPREINTE')): string | null {
  return cle && sub ? createHmac('sha256', cle).update(sub).digest('hex') : null;
}

/** Identifiant stable : la même étincelle renvoyée est ignorée par oostudy.ma. */
export function idStable(prefixe: string, ...parties: string[]): string {
  const h = createHash('sha256').update(parties.join('|')).digest('hex').slice(0, 32);
  return `repero-${prefixe}-${h}`.slice(0, 64);
}

export function signer(corps: string, date: string, cle: string): string {
  return createHmac('sha256', cle).update(`${date}.${corps}`).digest('hex');
}

/** Semaine ISO (ex. « 2026-W50 ») : une même pause n'est signalée qu'une fois par semaine. */
export function semaineIso(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const an = t.getUTCFullYear();
  return `${an}-W${String(Math.ceil(((t.getTime() - Date.UTC(an, 0, 1)) / JOUR + 1) / 7)).padStart(2, '0')}`;
}

const jourUtc = (d: Date) => d.toISOString().slice(0, 10);

/** Étincelle à envoyer pour un élève aujourd'hui, ou null. Pure (testée). */
export function etincellePour(s: Serie, maintenant = new Date()): Etincelle | null {
  if (!s.lastActiveAt) return null;
  const jours = Math.floor((maintenant.getTime() - s.lastActiveAt.getTime()) / JOUR);
  if (jours >= PAUSE_MIN_JOURS && jours <= PAUSE_MAX_JOURS && s.longest >= SERIE_MIN_AVANT_PAUSE) {
    return {
      id: idStable('pause', s.studentId, semaineIso(maintenant)),
      type: 'risque_decrochage',
      niveau: 'attention',
      resume: `Routine Repero interrompue depuis ${jours} jours, après une vraie régularité.`,
      survenu_le: maintenant.toISOString(),
      lien: LIEN,
    };
  }
  // Palier de régularité atteint lors de la dernière séance (dans les 36 dernières heures).
  if (jours <= 1 && maintenant.getTime() - s.lastActiveAt.getTime() <= 36 * 3600e3 && (PALIERS as readonly number[]).includes(s.current)) {
    const debut = new Date(s.lastActiveAt.getTime() - (s.current - 1) * JOUR);
    return {
      id: idStable('serie', s.studentId, String(s.current), jourUtc(debut)),
      type: 'progres',
      niveau: 'info',
      resume: `Routine Repero tenue ${s.current} jours d'affilée.`,
      survenu_le: s.lastActiveAt.toISOString(),
      lien: LIEN,
    };
  }
  return null;
}

/** Envoie une étincelle. Ne lève jamais : le résultat dit ce qui s'est passé. */
export async function envoyer(sub: string, e: Etincelle, f: typeof fetch = fetch): Promise<Resultat> {
  const cle = secret('ETINCELLE_SECRET_REPERO'), eleve = empreinte(sub);
  if (!cle || !eleve) return 'config';
  const corps = JSON.stringify({ id: e.id, eleve, type: e.type, niveau: e.niveau, resume: e.resume, survenu_le: e.survenu_le, lien: e.lien });
  const date = String(Math.floor(Date.now() / 1000));
  try {
    const r = await f(`${base()}/api/interne/etincelle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-etincelle-source': 'repero', 'x-etincelle-date': date, 'x-etincelle-signature': signer(corps, date, cle) },
      body: corps,
      signal: AbortSignal.timeout(8000),
    });
    const j = (await r.json().catch(() => ({}))) as { garde?: boolean; double?: boolean; error?: string; raison?: string };
    if (!r.ok) { console.error('[etincelles] oostudy.ma', r.status, j.error ?? '', j.raison ?? ''); return 'erreur'; }
    return j.double ? 'double' : j.garde ? 'garde' : 'sans_accord';
  } catch (err) {
    console.error('[etincelles] envoi', err instanceof Error ? err.message : err);
    return 'erreur';
  }
}
