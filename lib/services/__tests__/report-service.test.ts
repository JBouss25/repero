import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/db/client', () => ({ prisma: { parentLink: { findMany: async () => [] } } }));
const envoi = vi.fn();
vi.mock('resend', () => ({ Resend: class { emails = { send: envoi }; } }));

describe('rapport hebdomadaire : destinataires', () => {
  it('sans parent relié, aucun e-mail n’est envoyé (plus d’adresse de test de repli)', async () => {
    process.env.TEST_PARENT_EMAIL = 'test@example.test';
    const { sendWeeklyParentReport, destinatairesRapport } = await import('../report-service');
    expect(await destinatairesRapport('t1', 'e1')).toEqual([]);
    expect(await sendWeeklyParentReport('t1', 'e1')).toBe('sans_destinataire');
    expect(envoi).not.toHaveBeenCalled();
  });
});
