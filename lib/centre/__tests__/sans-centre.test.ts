import { describe, it, expect } from 'vitest';
import { sansCentre } from '../sans-centre';

describe('élève sans centre', () => {
  it('repère l’espace personnel d’un élève', () => {
    expect(sansCentre({ tenantId: 'p_u_abc', roles: ['student'] })).toBe(true);
    expect(sansCentre({ tenantId: 'c_123', roles: ['student'] })).toBe(false);
    expect(sansCentre({ tenantId: 'p_u_abc', roles: ['parent'] })).toBe(false);
  });
});
