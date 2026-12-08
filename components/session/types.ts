import type { SelectedItem, Session } from '@/lib/engine/types';
import type { ItemContent, Verdict } from '@/lib/items/logic';

/** Item de session tel que l'API le renvoie : sélection du moteur + contenu affichable (sans la bonne réponse). */
export type SessionItemView = SelectedItem & { content: ItemContent };
export type SessionView = Omit<Session, 'items'> & { items: SessionItemView[] };
export type AnswerFeedback = Verdict;
