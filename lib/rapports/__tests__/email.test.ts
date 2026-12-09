import { describe, it, expect } from 'vitest';
import { contenuRapport } from '../email';

describe('e-mail du rapport hebdomadaire', () => {
  const d = {
    sessions: 3, alertes: 1, lien: 'https://repero.oostudy.ma/reports',
    competences: [{ intitule: 'Distinguer masse et poids', maitrise: 0.92, acquise: true }, { intitule: 'Lire un graphique <v(t)>', maitrise: 0.4, acquise: false }],
  };
  it('accents intacts, intitulés et pourcentages lisibles', () => {
    const c = contenuRapport(d);
    expect(c.sujet).toBe('Repero — le rapport de la semaine');
    expect(c.texte).toContain('Assiduité : 3 séances cette semaine.');
    expect(c.texte).toContain('- Distinguer masse et poids : 92 % (acquise)');
    expect(c.texte + c.html + c.sujet).not.toMatch(/Ã|â€/);
    expect(c.html).toContain('<meta charset="utf-8">');
  });
  it('échappe le HTML des intitulés', () => {
    const c = contenuRapport(d);
    expect(c.html).toContain('Lire un graphique &lt;v(t)&gt;');
    expect(c.html).not.toContain('<v(t)>');
  });
  it('sans données : message clair, singulier correct, pas de lien vide', () => {
    const c = contenuRapport({ sessions: 1, alertes: 0, competences: [], lien: null });
    expect(c.texte).toContain('1 séance cette semaine');
    expect(c.texte).toContain('Pas encore de données');
    expect(c.html).not.toContain('href');
  });
});
