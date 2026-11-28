import { Tenant } from '@/types/database'

type Occupant = Pick<Tenant, 'id' | 'start_date' | 'created_at'>

/**
 * Chọn người trả tiền của phòng trong số người đang ở (occupants đã lọc active + đúng phòng).
 * Ưu tiên rooms.payer_tenant_id nếu người đó còn ở; không thì người vào sớm nhất.
 */
export function pickPayer<T extends Occupant>(payerTenantId: string | null | undefined, occupants: T[]): T | null {
  if (occupants.length === 0) return null
  const chosen = payerTenantId ? occupants.find((t) => t.id === payerTenantId) : undefined
  if (chosen) return chosen
  return [...occupants].sort((a, b) =>
    a.start_date.localeCompare(b.start_date) || a.created_at.localeCompare(b.created_at)
  )[0]
}
