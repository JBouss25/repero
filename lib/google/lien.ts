// Liens Google Drive (sans dépendance : utilisable partout, y compris dans la lecture du modèle Excel).

/** Identifiant d'un fichier à partir d'un lien Drive / Docs / Sheets, de « drive:ID » ou de l'identifiant seul. */
export function idDrive(lien: string): string | null {
  const s = lien.trim();
  const m = s.match(/^drive:([A-Za-z0-9_-]{10,})$/)
    || s.match(/^https:\/\/(?:docs|drive)\.google\.com\/(?:[a-z]+\/)?(?:u\/\d+\/)?(?:spreadsheets\/|file\/|document\/|presentation\/)?d\/([A-Za-z0-9_-]{10,})/)
    || s.match(/^https:\/\/drive\.google\.com\/(?:open|uc)\?(?:.*&)?id=([A-Za-z0-9_-]{10,})/)
    || s.match(/^([A-Za-z0-9_-]{20,})$/);
  return m ? m[1] : null;
}

/** « drive:ID » si la valeur est un lien Google Drive / Docs ou déjà « drive:ID » ; sinon null. */
export function imageDrive(valeur: string): string | null {
  const s = valeur.trim();
  if (!/^drive:|^https:\/\/(docs|drive)\.google\.com\//.test(s)) return null;
  const id = idDrive(s);
  return id ? `drive:${id}` : null;
}
