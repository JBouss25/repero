// Lecture de fichiers Google Drive par un compte de service (lecture seule).
// Le propriétaire partage le classeur des items, et le dossier des figures, avec l'adresse du compte de service
// (droit « Lecteur ») : aucun fichier n'a besoin d'être public.
// Variables Vercel : GOOGLE_SA_EMAIL, GOOGLE_SA_PRIVATE_KEY (clé PEM du fichier JSON du compte de service).
import { SignJWT, importPKCS8 } from 'jose';
export { idDrive } from './lien';

const PORTEE = 'https://www.googleapis.com/auth/drive.readonly';
const API = 'https://www.googleapis.com/drive/v3/files';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const IMAGES_ACCEPTEES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

export class DriveErreur extends Error {
  constructor(public readonly code: 'NON_CONFIGURE' | 'INTROUVABLE' | 'TYPE' | 'TROP_LOURD' | 'GOOGLE', message: string) {
    super(message);
    this.name = 'DriveErreur';
  }
}

const sansGuillemets = (v: string) => v.trim().replace(/^(['"])([\s\S]*)\1$/, '$2').trim();

/** Fichier JSON du compte de service collé en entier dans une variable : on en extrait les champs utiles. */
function champJson(v: string | undefined, champ: 'client_email' | 'private_key'): string | null {
  const t = v?.trim();
  if (!t?.startsWith('{')) return null;
  try { const j = JSON.parse(t); return typeof j[champ] === 'string' ? j[champ] : null; } catch { return null; }
}

export function compteDeService(): string | null {
  const brut = process.env.GOOGLE_SA_EMAIL;
  const v = champJson(brut, 'client_email') ?? champJson(process.env.GOOGLE_SA_PRIVATE_KEY, 'client_email') ?? (brut ? sansGuillemets(brut) : '');
  return v || null;
}

/**
 * Clé privée telle qu'on la colle dans Vercel : valeur de « private_key » avec ou sans guillemets,
 * avec des « \n » écrits en toutes lettres ou de vrais retours à la ligne, ou même le fichier JSON entier.
 */
export function clePem(brut: string): string {
  let v = champJson(brut, 'private_key') ?? sansGuillemets(brut);
  v = v.replace(/\\r/g, '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const m = /-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/.exec(v);
  if (!m) return v;
  // Corps de la clé reformaté (espaces ou retours à la ligne perdus au copier-coller).
  const corps = m[1].replace(/[^A-Za-z0-9+/=]/g, '').match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN PRIVATE KEY-----\n${corps}\n-----END PRIVATE KEY-----\n`;
}

let jeton: { valeur: string; expire: number } | null = null;

async function obtenirJeton(): Promise<string> {
  if (jeton && jeton.expire > Date.now() + 60_000) return jeton.valeur;
  const email = compteDeService(), cle = process.env.GOOGLE_SA_PRIVATE_KEY;
  if (!email || !cle) throw new DriveErreur('NON_CONFIGURE', 'Google Drive n’est pas encore relié à Repero.');
  let pk: CryptoKey;
  try { pk = await importPKCS8(clePem(cle), 'RS256'); }
  catch {
    throw new DriveErreur('NON_CONFIGURE', 'La clé GOOGLE_SA_PRIVATE_KEY est mal copiée dans Vercel : collez la valeur de « private_key » du fichier JSON, de -----BEGIN PRIVATE KEY----- à -----END PRIVATE KEY-----, puis redéployez.');
  }
  const maintenant = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: PORTEE })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(email).setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(maintenant).setExpirationTime(maintenant + 3600)
    .sign(pk);
  const r = await fetchGoogle('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) {
    console.error('[Google Drive] jeton refusé', r.status, d?.error, d?.error_description);
    const detail = d?.error === 'invalid_grant' ? ' (adresse GOOGLE_SA_EMAIL différente de celle de la clé, clé supprimée, ou horloge)' : '';
    throw new DriveErreur('GOOGLE', `Connexion à Google Drive refusée : vérifiez GOOGLE_SA_EMAIL et GOOGLE_SA_PRIVATE_KEY${detail}.`);
  }
  jeton = { valeur: d.access_token, expire: Date.now() + (Number(d.expires_in) || 3600) * 1000 };
  return jeton.valeur;
}

async function fetchGoogle(url: string, init: RequestInit): Promise<Response> {
  try { return await fetch(url, init); }
  catch (err) {
    console.error('[Google Drive] réseau', (err as Error).message);
    throw new DriveErreur('GOOGLE', 'Google Drive ne répond pas pour le moment. Réessayez dans un instant.');
  }
}

async function appel(url: string): Promise<Response> {
  const r = await fetchGoogle(url, { headers: { Authorization: `Bearer ${await obtenirJeton()}` }, cache: 'no-store' });
  if (r.status === 403) {
    const d = await r.clone().json().catch(() => null);
    const raison = d?.error?.errors?.[0]?.reason ?? d?.error?.details?.[0]?.reason;
    if (raison === 'accessNotConfigured' || raison === 'SERVICE_DISABLED') {
      throw new DriveErreur('NON_CONFIGURE', 'L’API Google Drive n’est pas activée dans le projet Google Cloud : APIs et services > Bibliothèque > Google Drive API > Activer.');
    }
  }
  if (r.status === 404 || r.status === 403) {
    throw new DriveErreur('INTROUVABLE', `Fichier introuvable : partagez-le (droit « Lecteur ») avec ${compteDeService()}.`);
  }
  if (!r.ok) throw new DriveErreur('GOOGLE', `Google Drive a répondu ${r.status}.`);
  return r;
}

async function meta(id: string): Promise<{ name: string; mimeType: string; size?: string }> {
  const r = await appel(`${API}/${encodeURIComponent(id)}?fields=name,mimeType,size&supportsAllDrives=true`);
  return r.json();
}

async function contenuLimite(r: Response, max: number): Promise<Uint8Array> {
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.byteLength > max) throw new DriveErreur('TROP_LOURD', 'Fichier trop lourd.');
  return buf;
}

/** Classeur des items : Google Sheets (exporté en .xlsx) ou fichier .xlsx déposé dans Drive. */
export async function lireClasseur(id: string, maxOctets: number): Promise<{ nom: string; contenu: Uint8Array }> {
  const m = await meta(id);
  if (m.mimeType === 'application/vnd.google-apps.spreadsheet') {
    const r = await appel(`${API}/${encodeURIComponent(id)}/export?mimeType=${encodeURIComponent(XLSX_MIME)}`);
    return { nom: m.name, contenu: await contenuLimite(r, maxOctets) };
  }
  if (m.mimeType === XLSX_MIME) {
    if (Number(m.size) > maxOctets) throw new DriveErreur('TROP_LOURD', 'Fichier trop lourd.');
    const r = await appel(`${API}/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`);
    return { nom: m.name, contenu: await contenuLimite(r, maxOctets) };
  }
  throw new DriveErreur('TYPE', 'Ce lien ne mène pas à un Google Sheets ni à un fichier Excel (.xlsx).');
}

/** Figure d'un item : PNG, JPEG, WebP ou GIF (pas de SVG : il peut contenir du script). */
export async function lireImage(id: string, maxOctets: number): Promise<{ type: string; contenu: Uint8Array }> {
  const m = await meta(id);
  if (!(IMAGES_ACCEPTEES as readonly string[]).includes(m.mimeType)) throw new DriveErreur('TYPE', 'Format d’image non accepté (PNG, JPEG, WebP ou GIF).');
  if (Number(m.size) > maxOctets) throw new DriveErreur('TROP_LOURD', 'Image trop lourde.');
  const r = await appel(`${API}/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`);
  return { type: m.mimeType, contenu: await contenuLimite(r, maxOctets) };
}

/** Pour les tests. */
export function _oublierJeton() { jeton = null; }
