/** Espace personnel (aucun centre) : identifiant `p_<sub>` attribué par auth.oostudy.ma à un élève non inscrit. */
export const sansCentre = (user: { tenantId: string; roles: string[] }) =>
  user.roles.includes('student') && user.tenantId.startsWith('p_');
