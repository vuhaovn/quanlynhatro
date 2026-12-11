import type { SupabaseClient } from '@supabase/supabase-js'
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

/**
 * Đặt người trả tiền cho phòng + chuyển các hóa đơn CHƯA THU của phòng sang người đó
 * (hóa đơn lưu cứng tenant_id lúc tạo → nếu không chuyển, in/chi tiết vẫn hiện người cũ).
 * Hóa đơn đã thu giữ nguyên người cũ (lịch sử).
 */
export async function setRoomPayer(supabase: SupabaseClient, roomId: string, tenantId: string): Promise<string | null> {
  const { error } = await supabase.from('rooms').update({ payer_tenant_id: tenantId }).eq('id', roomId)
  if (error) return error.message
  return syncUnpaidInvoices(supabase, roomId, tenantId)
}

/** Chuyển các hóa đơn CHƯA THU của phòng sang người trả tiền tenantId. */
export async function syncUnpaidInvoices(supabase: SupabaseClient, roomId: string, tenantId: string): Promise<string | null> {
  const { error } = await supabase
    .from('invoices')
    .update({ tenant_id: tenantId })
    .eq('room_id', roomId)
    .eq('is_paid', false)
    .neq('tenant_id', tenantId)
  return error ? error.message : null
}
