// Rappel quotidien par e-mail : coupé. Il partait vers une adresse de test commune à tous les élèves,
// et un envoi aux élèves (souvent mineurs) demande d'abord leur consentement et un lien de désinscription.
export async function sendDailyReminders(): Promise<{ sent: number; desactive: true }> {
  return { sent: 0, desactive: true };
}
