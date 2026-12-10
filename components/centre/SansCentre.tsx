// Élève dont le compte OoStudy n'est rattaché à aucun centre : il est dans un espace personnel, sans les exercices
// ni le suivi de ses professeurs. Il rejoint son centre avec le code donné par la direction, dans « Mon compte ».
export function SansCentre({ compteUrl }: { compteUrl: string }) {
  return (
    <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Votre compte n’est inscrit dans aucun centre.</p>
      <p className="mt-1">
        Pour retrouver les exercices et le suivi de vos professeurs, saisissez le code de votre centre dans{' '}
        <a href={compteUrl} className="font-semibold underline" target="_blank" rel="noopener noreferrer">Mon compte OoStudy</a>,
        puis déconnectez-vous et reconnectez-vous ici.
      </p>
      <form method="POST" action="/api/auth/logout" className="mt-3">
        <button type="submit" className="rounded-md border border-amber-400 bg-white px-3 py-1.5 font-medium hover:bg-amber-100">Me déconnecter</button>
      </form>
    </div>
  );
}
