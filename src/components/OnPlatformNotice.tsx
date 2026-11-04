/** Rappel : tout se paie sur Bricojour. Variante client ou intervenant. */
export default function OnPlatformNotice({ audience, supportEmail, className = '' }: {
  audience: 'client' | 'worker'
  supportEmail?: string
  className?: string
}) {
  const report = supportEmail
    ? <> Si on vous le propose, <a href={`mailto:${supportEmail}?subject=Signalement%20paiement%20hors%20Bricojour`} className="font-semibold underline">signalez-le</a>.</>
    : null
  return (
    <aside className={`rounded-[16px] border-2 border-hiviz bg-hiviz/15 p-4 text-sm ${className}`}>
      {audience === 'client' ? (
        <>
          <p className="font-bold">Payez uniquement sur Bricojour</p>
          <p className="mt-1">
            C’est ce qui garde votre argent bloqué jusqu’à votre validation, vous permet de signaler un problème et vous fait gagner des points fidélité. Un paiement en direct vous fait perdre tout cela.{report}
          </p>
        </>
      ) : (
        <>
          <p className="font-bold">Encaissez uniquement via Bricojour</p>
          <p className="mt-1">
            Demander ou accepter un paiement en direct d’un client rencontré ici entraîne la suspension du compte (conditions générales, article 13). Payées sur Bricojour, vos missions comptent pour votre note et vous sont versées dès la validation du client.
          </p>
        </>
      )}
    </aside>
  )
}
