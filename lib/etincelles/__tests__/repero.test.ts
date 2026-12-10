import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'crypto';
import { empreinte, envoyer, etincellePour, idStable, semaineIso, signer } from '../repero';

const J = 86400e3;
const now = new Date('2026-12-10T08:00:00Z');
const serie = (o: Partial<{ current: number; longest: number; il_y_a: number }>) => ({
  studentId: 'sub-1', current: o.current ?? 0, longest: o.longest ?? 5, lastActiveAt: new Date(now.getTime() - (o.il_y_a ?? 0)),
});

describe('etincellePour', () => {
  it('signale une routine interrompue entre 7 et 30 jours', () => {
    const e = etincellePour(serie({ il_y_a: 9 * J }), now)!;
    expect(e.type).toBe('risque_decrochage');
    expect(e.resume).toContain('9 jours');
    expect(e.resume).not.toMatch(/@|</);
  });
  it('ne signale rien avant 7 jours, après 30 jours, ou sans vraie routine', () => {
    expect(etincellePour(serie({ il_y_a: 6 * J }), now)).toBeNull();
    expect(etincellePour(serie({ il_y_a: 31 * J }), now)).toBeNull();
    expect(etincellePour(serie({ il_y_a: 9 * J, longest: 2 }), now)).toBeNull();
    expect(etincellePour({ studentId: 'x', current: 0, longest: 9, lastActiveAt: null }, now)).toBeNull();
  });
  it('une seule étincelle de pause par semaine', () => {
    const a = etincellePour(serie({ il_y_a: 9 * J }), now)!;
    const b = etincellePour(serie({ il_y_a: 10 * J }), new Date(now.getTime() + J))!;
    const c = etincellePour(serie({ il_y_a: 16 * J }), new Date(now.getTime() + 7 * J))!;
    expect(a.id).toBe(b.id);
    expect(c.id).not.toBe(a.id);
  });
  it('signale un palier de régularité atteint récemment, avec un id stable', () => {
    const e = etincellePour(serie({ current: 7, il_y_a: 3600e3 }), now)!;
    expect(e.type).toBe('progres');
    expect(e.resume).toContain('7 jours');
    expect(etincellePour(serie({ current: 7, il_y_a: 2 * 3600e3 }), new Date(now.getTime() + 3600e3))!.id).toBe(e.id);
    expect(etincellePour(serie({ current: 8, il_y_a: 3600e3 }), now)).toBeNull();
    expect(etincellePour(serie({ current: 7, il_y_a: 2 * J }), now)).toBeNull();
  });
});

describe('outils', () => {
  it('semaine ISO et identifiant', () => {
    expect(semaineIso(new Date('2026-12-10T00:00:00Z'))).toBe('2026-W50');
    expect(semaineIso(new Date('2027-01-01T00:00:00Z'))).toBe('2026-W53');
    expect(idStable('pause', 'a')).toMatch(/^repero-pause-[0-9a-f]{32}$/);
  });
  it('empreinte = HMAC(ETINCELLE_EMPREINTE, sub)', () => {
    const k = 'k'.repeat(40);
    expect(empreinte('sub-1', k)).toBe(createHmac('sha256', k).update('sub-1').digest('hex'));
    expect(empreinte('sub-1', null)).toBeNull();
  });
});

describe('envoyer', () => {
  afterEach(() => vi.unstubAllEnvs());
  const e = etincellePour(serie({ il_y_a: 9 * J }), now)!;

  it('sans configuration, rien ne part', async () => {
    const f = vi.fn();
    expect(await envoyer('sub-1', e, f as unknown as typeof fetch)).toBe('config');
    expect(f).not.toHaveBeenCalled();
  });

  it('envoie un corps signé, sans le sub en clair', async () => {
    vi.stubEnv('ETINCELLE_SECRET_REPERO', 's'.repeat(40));
    vi.stubEnv('ETINCELLE_EMPREINTE', 'e'.repeat(40));
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, garde: false })));
    expect(await envoyer('sub-1', e, f as unknown as typeof fetch)).toBe('sans_accord');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    const h = init.headers as Record<string, string>;
    expect(url).toBe('https://www.oostudy.ma/api/interne/etincelle');
    expect(h['x-etincelle-source']).toBe('repero');
    expect(h['x-etincelle-signature']).toBe(signer(String(init.body), h['x-etincelle-date'], 's'.repeat(40)));
    expect(String(init.body)).not.toContain('sub-1');
    expect(JSON.parse(String(init.body)).eleve).toMatch(/^[0-9a-f]{64}$/);
  });

  it('erreur réseau ou refus : résultat « erreur », sans exception', async () => {
    vi.stubEnv('ETINCELLE_SECRET_REPERO', 's'.repeat(40));
    vi.stubEnv('ETINCELLE_EMPREINTE', 'e'.repeat(40));
    expect(await envoyer('sub-1', e, (async () => { throw new Error('x'); }) as unknown as typeof fetch)).toBe('erreur');
    expect(await envoyer('sub-1', e, (async () => new Response('{"error":"signature"}', { status: 401 })) as unknown as typeof fetch)).toBe('erreur');
  });
});
