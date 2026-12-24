import type { MissionStatus } from './types'

export const STATUS_LABEL: Record<MissionStatus, string> = {
  pending_payment: 'Vérification de la carte',
  searching: 'Recherche d’un intervenant',
  matched: 'Intervenant en route',
  in_progress: 'Intervention en cours',
  awaiting_validation: 'À confirmer',
  completed: 'Terminée',
  cancelled: 'Annulée',
  disputed: 'Problème signalé',
}

export const SLOT_LABEL = {
  asap: 'Dès que possible',
  morning: 'Ce matin',
  afternoon: 'Cet après-midi',
  evening: 'En soirée',
} as const

/** Étapes affichées au client, dans l'ordre. */
export const CLIENT_STEPS = ['Demande', 'Intervenant', 'Devis accepté', 'Travaux finis', 'Paiement'] as const

export function clientStepIndex(status: MissionStatus, quoteAccepted: boolean) {
  switch (status) {
    case 'pending_payment': return -1
    case 'searching': return 0
    case 'matched': return 1
    case 'in_progress': return quoteAccepted ? 2 : 1
    case 'awaiting_validation':
    case 'disputed': return 3
    case 'completed': return 4
    default: return -1
  }
}

export function statusTone(status: MissionStatus) {
  if (status === 'awaiting_validation') return 'bg-hiviz text-night'
  if (status === 'completed') return 'bg-ok/10 text-ok'
  if (status === 'cancelled' || status === 'disputed') return 'bg-alert/10 text-alert'
  return 'bg-plaster/10 text-plaster'
}
