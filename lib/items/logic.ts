// Logique des items, sans accès à la base : présentation à l'élève (sans la bonne réponse),
// correction côté serveur et lecture des lignes du modèle Excel d'import.
import { imageDrive } from '@/lib/google/lien';
import type { BloomLevel, Curriculum, ItemFormat, Phase } from '@/lib/engine/types';

export interface OptionRow { id: string; label: string; errorType: string; position: number; isCorrect: boolean }
export interface ItemRow {
  id: string; label: string; format: ItemFormat; imageUrl: string | null; explanation: string | null;
  numericAnswer: number | null; numericTolerance: number | null; distractors: OptionRow[];
  hints?: string[];
}

/** Ce que voit l'élève : jamais la bonne réponse ni les types d'erreur. */
export interface ItemContent {
  label: string; format: ItemFormat; imageUrl: string | null;
  options: { id: string; label: string }[];
  numeric: boolean;
  /** Nombre d'indices disponibles ; leur texte n'est envoyé qu'à la demande de l'élève. */
  hintCount: number;
}

/** Un item n'est proposé que si le serveur sait le corriger. */
export function estJouable(it: Pick<ItemRow, 'format' | 'numericAnswer' | 'distractors'>): boolean {
  if (it.format === 'numeric') return it.numericAnswer != null && Number.isFinite(it.numericAnswer);
  return it.distractors.length >= 2 && it.distractors.filter((d) => d.isCorrect).length === 1;
}

/** Adresse servie au navigateur : https telle quelle ; un fichier Google Drive passe par le serveur Repero. */
export function imageAffichable(itemId: string, u: string | null): string | null {
  if (!u) return null;
  if (u.startsWith('drive:')) return `/api/items/${encodeURIComponent(itemId)}/image`;
  return /^https:\/\//.test(u) ? u : null;
}

/** Mélange de Fisher-Yates (aléa injectable pour les tests). */
export function melanger<T>(a: T[], alea: () => number = Math.random): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

export function contenu(it: ItemRow, alea: () => number = Math.random): ItemContent {
  const numeric = it.format === 'numeric';
  const tri = it.distractors.slice().sort((a, b) => a.position - b.position);
  // Vrai/Faux : ordre fixe ; autres formats : options mélangées à chaque présentation.
  const opts = numeric ? [] : it.format === 'true_false' ? tri : melanger(tri, alea);
  return { label: it.label, format: it.format, imageUrl: imageAffichable(it.id, it.imageUrl), numeric, options: opts.map((d) => ({ id: d.id, label: d.label })), hintCount: it.hints?.length ?? 0 };
}

/** « 3,5 », « 3.5 », « 1 000 » → nombre. */
export function lireNombre(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s| | /g, '').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s); return Number.isFinite(n) ? n : null;
}

export interface Verdict {
  correct: boolean; correctOptionId: string | null; correctLabel: string;
  chosenErrorType: string | null; explanation: string | null;
}

export function corriger(it: ItemRow, rep: { optionId?: string | null; value?: string | number | null }): Verdict {
  const explanation = it.explanation || null;
  if (it.format === 'numeric') {
    const v = lireNombre(rep.value), att = it.numericAnswer as number;
    const tol = Math.abs(it.numericTolerance ?? 0) || Math.max(1e-9, Math.abs(att) * 1e-6);
    const correct = v != null && Math.abs(v - att) <= tol;
    return { correct, correctOptionId: null, correctLabel: String(att).replace('.', ','), chosenErrorType: null, explanation };
  }
  const bonne = it.distractors.find((d) => d.isCorrect) || null;
  const choisie = rep.optionId ? it.distractors.find((d) => d.id === rep.optionId) || null : null;
  const correct = !!bonne && !!choisie && choisie.id === bonne.id;
  return {
    correct, correctOptionId: bonne?.id ?? null, correctLabel: bonne?.label ?? '',
    chosenErrorType: choisie && !correct ? choisie.errorType || null : null, explanation,
  };
}

// ---------- Import du modèle Excel ----------

const BLOOMS: BloomLevel[] = ['remember', 'understand', 'apply', 'analyze', 'evaluate'];
const CURRICULA: Curriculum[] = ['marocain', 'francais', 'commun'];
const FORMATS: ItemFormat[] = ['qcm', 'numeric', 'true_false', 'guided', 'graph'];
const PHASES: Phase[] = ['warmup', 'core', 'self_eval', 'challenge'];
const LETTRES = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

export interface ItemImport {
  competenceId: string; chapter: string; level: string; bloom: BloomLevel; difficulty: number; curriculum: Curriculum;
  targetTimeS: number; format: ItemFormat; phases: Phase[]; label: string; imageUrl: string | null; explanation: string | null;
  numericAnswer: number | null; numericTolerance: number | null; hints: string[];
  options: { label: string; errorType: string; position: number; isCorrect: boolean }[];
}

export const MAX_INDICES = 3;

/** Indices d'une ligne : hint_1…hint_3 (« hint » et « indice_1 »… acceptés), dans l'ordre, cases vides ignorées. */
export function lireIndices(row: Record<string, unknown>): string[] {
  const r: string[] = [];
  for (let n = 1; n <= MAX_INDICES; n++) {
    const cles = n === 1 ? ['hint_1', 'hint', 'indice_1', 'indice'] : [`hint_${n}`, `indice_${n}`];
    const v = cles.map((k) => txt(row[k])).find(Boolean);
    if (v) r.push(v);
  }
  return r;
}

const txt = (v: unknown) => (v == null ? '' : String(v)).trim();

/** Adresse d'image acceptée : https publique, ou fichier Google Drive (« drive:ID »). */
export function imageValide(u: string): boolean {
  if (/^drive:[A-Za-z0-9_-]{10,}$/.test(u)) return true;
  try { const x = new URL(u); return x.protocol === 'https:'; } catch { return false; }
}

/** Lit une ligne du modèle (clés = en-têtes de colonnes). Renvoie l'item ou la liste des problèmes. */
export function lireLigne(row: Record<string, unknown>): { item: ItemImport } | { erreurs: string[] } {
  const e: string[] = [];
  const g = (k: string) => txt(row[k]);
  const competenceId = g('competence_id'), chapter = g('chapter'), level = g('level'), label = g('label');
  if (!competenceId) e.push('competence_id manquant');
  if (!chapter) e.push('chapter manquant');
  if (!level) e.push('level manquant');
  if (!label) e.push('label (énoncé) manquant');
  if (label.length > 4000) e.push('énoncé trop long (4000 caractères au plus)');
  const bloom = g('bloom').toLowerCase() as BloomLevel;
  if (!BLOOMS.includes(bloom)) e.push(`bloom invalide (${BLOOMS.join(', ')})`);
  const curriculum = (g('curriculum').toLowerCase() || 'commun') as Curriculum;
  if (!CURRICULA.includes(curriculum)) e.push(`curriculum invalide (${CURRICULA.join(', ')})`);
  const format = (g('format').toLowerCase() || 'qcm') as ItemFormat;
  if (!FORMATS.includes(format)) e.push(`format invalide (${FORMATS.join(', ')})`);
  const difficulty = lireNombre(row['difficulty']);
  if (difficulty == null || !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) e.push('difficulty : entier de 1 à 5');
  const targetTimeS = lireNombre(row['target_time_s']) ?? 60;
  if (!Number.isInteger(targetTimeS) || targetTimeS < 5 || targetTimeS > 3600) e.push('target_time_s : entier de 5 à 3600 secondes');
  const phases = g('phases').split(/[,;]/).map((p) => p.trim().toLowerCase()).filter(Boolean) as Phase[];
  if (!phases.length || phases.some((p) => !PHASES.includes(p))) e.push(`phases invalides (${PHASES.join(', ')}, séparées par des virgules)`);
  // Un lien Google Drive collé tel quel (« Copier le lien ») est ramené à « drive:ID ».
  const imageBrute = g('image_url'), imageUrl = imageBrute ? imageDrive(imageBrute) ?? imageBrute : null;
  if (imageUrl && !imageValide(imageUrl)) e.push('image_url : lien Google Drive, « drive:ID_DU_FICHIER » ou adresse https');
  const explanation = g('explanation') || null;
  const hints = lireIndices(row);
  if (hints.some((h) => h.length > 1000)) e.push('indice trop long (1000 caractères au plus)');

  let numericAnswer: number | null = null, numericTolerance: number | null = null;
  const options: ItemImport['options'] = [];
  if (format === 'numeric') {
    numericAnswer = lireNombre(row['numeric_answer']);
    if (numericAnswer == null) e.push('numeric_answer obligatoire pour le format numeric');
    numericTolerance = g('numeric_tolerance') ? lireNombre(row['numeric_tolerance']) : null;
    if (g('numeric_tolerance') && (numericTolerance == null || numericTolerance < 0)) e.push('numeric_tolerance : nombre positif');
  } else {
    const bonne = g('correct_option').toLowerCase();
    LETTRES.forEach((l, i) => {
      const lab = g(`option_${l}`);
      if (lab) options.push({ label: lab, errorType: g(`error_type_${l}`), position: i, isCorrect: bonne === l });
    });
    if (options.length < 2) e.push('au moins 2 options (option_a, option_b…)');
    if (!LETTRES.includes(bonne as (typeof LETTRES)[number])) e.push('correct_option : lettre de la bonne option (A, B, C…)');
    else if (!options.some((o) => o.isCorrect)) e.push(`correct_option ${bonne.toUpperCase()} : cette option est vide`);
  }
  if (e.length) return { erreurs: e };
  return { item: { competenceId, chapter, level, bloom, difficulty: difficulty as number, curriculum, targetTimeS, format, phases, label,
    imageUrl, explanation, numericAnswer, numericTolerance, hints, options } };
}
