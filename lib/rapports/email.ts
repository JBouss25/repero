// Contenu du rapport hebdomadaire envoyé aux parents (texte et HTML), sans accès à la base.

export interface DonneesRapport {
  sessions: number;
  alertes: number;
  competences: { intitule: string; maitrise: number; acquise: boolean }[];
  lien: string | null;
}

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const pct = (x: number) => `${Math.round(Math.min(1, Math.max(0, x)) * 100)} %`;

export function contenuRapport(d: DonneesRapport): { sujet: string; texte: string; html: string } {
  const sujet = 'Repero — le rapport de la semaine';
  const seances = `${d.sessions} séance${d.sessions > 1 ? 's' : ''} cette semaine`;
  const lignes = d.competences.map((c) => `${c.intitule} : ${pct(c.maitrise)}${c.acquise ? ' (acquise)' : ''}`);
  const alertes = d.alertes ? `${d.alertes} point${d.alertes > 1 ? 's' : ''} à surveiller, suivi${d.alertes > 1 ? 's' : ''} par le tuteur.` : null;

  const texte = [
    'Bonjour,', '', `Assiduité : ${seances}.`, '',
    'Compétences les plus avancées :', ...(lignes.length ? lignes.map((l) => `- ${l}`) : ['- Pas encore de données']),
    ...(alertes ? ['', alertes] : []),
    ...(d.lien ? ['', `Voir le rapport complet : ${d.lien}`] : []),
    '', 'L’équipe Repero',
  ].join('\n');

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;color:#17253A">`
    + `<h2>Le rapport de la semaine</h2>`
    + `<p><strong>Assiduité :</strong> ${echapper(seances)}.</p>`
    + `<h3>Compétences les plus avancées</h3><ul>${lignes.length ? lignes.map((l) => `<li>${echapper(l)}</li>`).join('') : '<li>Pas encore de données</li>'}</ul>`
    + (alertes ? `<p>${echapper(alertes)}</p>` : '')
    + (d.lien ? `<p><a href="${echapper(d.lien)}">Voir le rapport complet</a></p>` : '')
    + `<p>L’équipe Repero</p></body></html>`;
  return { sujet, texte, html };
}
