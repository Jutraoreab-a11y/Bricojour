export type MissionStatus =
  | 'pending_payment'
  | 'searching'
  | 'matched'
  | 'in_progress'
  | 'awaiting_validation'
  | 'completed'
  | 'cancelled'
  | 'disputed'

export type Category = {
  id: number
  slug: string
  name: string
  description: string | null
  excluded_work: string | null
  hourly_rate_cents: number
  max_hours: number
  min_billed_hours: number
  is_active: boolean
  sort_order: number
}

export type Mission = {
  id: string
  client_id: string
  worker_id: string | null
  category_id: number
  title: string
  description: string | null
  address: string
  photo_paths: string[]
  scheduled_date: string
  slot: 'asap' | 'morning' | 'afternoon' | 'evening'
  status: MissionStatus
  hourly_rate_cents: number
  estimated_hours: number
  actual_hours: number | null
  billed_hours: number | null
  min_billed_hours: number
  area_label: string | null
  material_cents: number
  material_photo_path: string | null
  material_status: 'none' | 'pending' | 'approved' | 'rejected'
  labor_cents: number
  blocked_at: string | null
  blocked_reason: string | null
  removed_reason: string | null
  stripe_payment_intent_id: string | null
  stripe_transfer_id: string | null
  created_at: string
  matched_at: string | null
  started_at: string | null
  finished_at: string | null
  validated_at: string | null
  dispute_reason: string | null
  is_test: boolean
  confirmed_at: string | null
  satisfaction: 'tres_bien' | 'assez_bon' | 'insatisfait' | null
  categories?: { name: string; max_hours: number } | null
}

export type PublicProfile = {
  id: string
  full_name: string | null
  avatar_url: string | null
  rating_avg: number
  rating_count: number
}

export type Expense = {
  id: string
  mission_id: string
  label: string
  amount_cents: number
  quote_id: string | null
  photo_path: string | null
  status: 'pending' | 'approved' | 'rejected'
}

/** `paid` = accepté et garanti sur la carte ; le débit a lieu après les travaux. */
type QuoteBase = {
  id: string
  kind: 'initial' | 'extra'
  status: 'sent' | 'paid' | 'refused' | 'replaced'
  hours: number
  note: string | null
  labor_amount: number
  materials_amount: number
  created_at: string
}
/** Devis vu par le client (vue client_quotes) : jamais la commission de l'intervenant. */
export type ClientQuote = QuoteBase & { platform_fee_client: number; discount_amount: number; gross_amount: number }
/** Devis vu par l'intervenant (vue provider_quotes) : jamais les frais du client. */
export type ProviderQuote = QuoteBase & { platform_fee_provider: number; net_amount: number }

/** Suivi de l'argent côté client (vue client_transactions). */
export type ClientPayment = {
  status: 'pending_capture' | 'captured' | 'transferred' | 'failed' | 'refunded'
  gross_amount: number
  captured_at: string | null
  released_at: string | null
  refund_amount: number
  refunded_at: string | null
}

/** Suivi de l'argent côté intervenant (vue provider_transactions). */
export type ProviderPayment = {
  mission_id: string
  status: ClientPayment['status']
  payout_amount: number
  captured_at: string | null
  released_at: string | null
  transferred_at: string | null
  is_test: boolean
}

export type ChatMessage = {
  id: string
  chat_id: string
  sender_id: string
  body: string | null
  photo_path: string | null
  masked?: boolean
  created_at: string
}
