import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { idDrive, imageDrive } from '../lien';
import { lireClasseur, lireImage, DriveErreur, _oublierJeton, clePem, compteDeService } from '../drive';
import { lireLigne } from '@/lib/items/logic';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-12345';

describe('liens Google Drive', () => {
  it.each([
    [`https://docs.google.com/spreadsheets/d/${ID}/edit?usp=sharing`, ID],
    [`https://drive.google.com/file/d/${ID}/view?usp=drive_link`, ID],
    [`https://drive.google.com/open?id=${ID}`, ID],
    [`https://drive.google.com/uc?export=view&id=${ID}`, ID],
    [`https://docs.google.com/spreadsheets/u/0/d/${ID}/edit`, ID],
    [`drive:${ID}`, ID],
    [ID, ID],
    ['https://exemple.ma/fichier', null],
    ['abc', null],
  ])('%s', (lien, attendu) => { expect(idDrive(lien)).toBe(attendu); });

  it('imageDrive ne convertit que les liens Google', () => {
    expect(imageDrive(`https://drive.google.com/file/d/${ID}/view`)).toBe(`drive:${ID}`);
    expect(imageDrive('https://exemple.ma/a.png')).toBeNull();
    expect(imageDrive(ID)).toBeNull();
  });

  it('le modèle Excel accepte un lien Drive collé tel quel', () => {
    const r = lireLigne({ competence_id: 'C', chapter: 'c', level: 'l', bloom: 'apply', difficulty: 2, phases: 'core', label: 'Q',
      option_a: 'x', option_b: 'y', correct_option: 'A', image_url: `https://drive.google.com/file/d/${ID}/view?usp=sharing` });
    expect('item' in r && r.item.imageUrl).toBe(`drive:${ID}`);
  });
});

describe('lecture par le compte de service', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().replace(/\n/g, '\\n');
  const appels: string[] = [];
  const reponses = new Map<string, () => Response>();

  beforeEach(() => {
    _oublierJeton(); appels.length = 0; reponses.clear();
    process.env.GOOGLE_SA_EMAIL = 'repero@projet.iam.gserviceaccount.com';
    process.env.GOOGLE_SA_PRIVATE_KEY = pem;
    reponses.set('token', () => Response.json({ access_token: 'jeton-1', expires_in: 3600 }));
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      appels.push(url);
      if (url.startsWith('https://oauth2.googleapis.com/token')) {
        const corps = new URLSearchParams(String(init?.body));
        expect(corps.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
        return reponses.get('token')!();
      }
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer jeton-1');
      for (const [k, f] of reponses) if (k !== 'token' && url.includes(k)) return f();
      return new Response('', { status: 404 });
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.GOOGLE_SA_EMAIL; delete process.env.GOOGLE_SA_PRIVATE_KEY; });

  it('exporte un Google Sheets en .xlsx (un seul jeton pour deux appels)', async () => {
    reponses.set('/export?', () => new Response(new Uint8Array([1, 2, 3])));
    reponses.set('?fields=', () => Response.json({ name: 'Items PC', mimeType: 'application/vnd.google-apps.spreadsheet' }));
    const r = await lireClasseur(ID, 1000);
    expect(r.nom).toBe('Items PC');
    expect([...r.contenu]).toEqual([1, 2, 3]);
    await lireClasseur(ID, 1000);
    expect(appels.filter((u) => u.includes('oauth2')).length).toBe(1);
  });

  it('refuse un autre type de fichier, et explique le partage si le fichier est introuvable', async () => {
    reponses.set('?fields=', () => Response.json({ name: 'doc', mimeType: 'application/pdf' }));
    await expect(lireClasseur(ID, 1000)).rejects.toMatchObject({ code: 'TYPE' });
    reponses.set('?fields=', () => new Response('', { status: 404 }));
    await expect(lireClasseur(ID, 1000)).rejects.toThrow(/repero@projet\.iam\.gserviceaccount\.com/);
  });

  it('image : refuse le SVG et les fichiers trop lourds', async () => {
    reponses.set('?fields=', () => Response.json({ name: 'f.svg', mimeType: 'image/svg+xml', size: '10' }));
    await expect(lireImage(ID, 1000)).rejects.toMatchObject({ code: 'TYPE' });
    reponses.set('?fields=', () => Response.json({ name: 'f.png', mimeType: 'image/png', size: '5000' }));
    await expect(lireImage(ID, 1000)).rejects.toMatchObject({ code: 'TROP_LOURD' });
    reponses.set('?fields=', () => Response.json({ name: 'f.png', mimeType: 'image/png', size: '4' }));
    reponses.set('?alt=media', () => new Response(new Uint8Array([9, 9, 9, 9])));
    expect((await lireImage(ID, 1000)).type).toBe('image/png');
  });

  it('sans variables : erreur « non configuré »', async () => {
    delete process.env.GOOGLE_SA_PRIVATE_KEY;
    const e = await lireClasseur(ID, 1000).catch((x) => x);
    expect(e).toBeInstanceOf(DriveErreur);
    expect(e.code).toBe('NON_CONFIGURE');
  });
});

describe('clé du compte de service collée dans Vercel', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const json = JSON.stringify({ type: 'service_account', client_email: 'sa@p.iam.gserviceaccount.com', private_key: pem });
  const echappee = JSON.stringify(pem).slice(1, -1); // telle qu'elle apparaît dans le fichier JSON : avec des \n

  it.each([
    ['vrais retours à la ligne', pem],
    ['\\n écrits en toutes lettres', echappee],
    ['avec les guillemets du JSON', `"${echappee}"`],
    ['retours Windows', pem.replace(/\n/g, '\r\n')],
    ['tout sur une ligne avec des espaces', pem.replace(/\n/g, ' ')],
    ['fichier JSON entier', json],
  ])('%s', (_n, v) => { expect(clePem(v)).toBe(pem); });

  it('adresse lue dans le JSON ou sans guillemets', () => {
    process.env.GOOGLE_SA_EMAIL = ' "sa@p.iam.gserviceaccount.com" ';
    expect(compteDeService()).toBe('sa@p.iam.gserviceaccount.com');
    delete process.env.GOOGLE_SA_EMAIL; process.env.GOOGLE_SA_PRIVATE_KEY = json;
    expect(compteDeService()).toBe('sa@p.iam.gserviceaccount.com');
    delete process.env.GOOGLE_SA_PRIVATE_KEY;
  });

  it('clé illisible : message clair au lieu d’une erreur inattendue', async () => {
    _oublierJeton();
    process.env.GOOGLE_SA_EMAIL = 'sa@p.iam.gserviceaccount.com'; process.env.GOOGLE_SA_PRIVATE_KEY = 'MIIEvQIBADANBg';
    await expect(lireClasseur('x', 1000)).rejects.toMatchObject({ code: 'NON_CONFIGURE', message: expect.stringContaining('GOOGLE_SA_PRIVATE_KEY') });
    delete process.env.GOOGLE_SA_EMAIL; delete process.env.GOOGLE_SA_PRIVATE_KEY;
  });

  it('API Drive non activée, ou réseau coupé : message précis', async () => {
    _oublierJeton();
    process.env.GOOGLE_SA_EMAIL = 'sa@p.iam.gserviceaccount.com'; process.env.GOOGLE_SA_PRIVATE_KEY = pem;
    let reseau = true;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.startsWith('https://oauth2')) return Response.json({ access_token: 't', expires_in: 3600 });
      if (!reseau) throw new TypeError('fetch failed');
      return Response.json({ error: { code: 403, errors: [{ reason: 'accessNotConfigured' }] } }, { status: 403 });
    }));
    await expect(lireClasseur('x', 1000)).rejects.toMatchObject({ code: 'NON_CONFIGURE', message: expect.stringContaining('Google Drive API') });
    reseau = false;
    await expect(lireClasseur('x', 1000)).rejects.toMatchObject({ code: 'GOOGLE', message: expect.stringContaining('ne répond pas') });
    vi.unstubAllGlobals(); delete process.env.GOOGLE_SA_EMAIL; delete process.env.GOOGLE_SA_PRIVATE_KEY;
  });
});
