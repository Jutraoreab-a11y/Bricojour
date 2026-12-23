import { STATUS_LABEL, statusTone } from '@/lib/status'
import type { MissionStatus } from '@/lib/types'

export default function StatusChip({ status }: { status: MissionStatus }) {
  return <span className={`chip max-w-[45%] shrink-0 text-center ${statusTone(status)}`}>{STATUS_LABEL[status]}</span>
}
