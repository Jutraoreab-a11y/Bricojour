/** Mission lancée avec le code de test : chacun doit savoir qu'aucun argent n'est en jeu. */
export default function TestBadge({ className = '' }: { className?: string }) {
  return (
    <p className={`rounded-[16px] border-2 border-dashed border-plaster/60 bg-plaster/10 px-4 py-3 text-sm ${className}`}>
      <strong className="text-plaster">Mission test.</strong> Les montants sont affichés pour l’essai : rien n’est débité ni versé.
    </p>
  )
}
