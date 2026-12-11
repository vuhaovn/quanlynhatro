'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { ChevronRight, Wallet } from 'lucide-react'
import { Tenant } from '@/types/database'
import { setRoomPayer, syncUnpaidInvoices } from '@/lib/payer'

interface Props {
  roomId: string
  occupants: Tenant[]
  payerId: string | null   // đã resolve bằng pickPayer
  explicit: boolean        // true nếu rooms.payer_tenant_id trỏ đúng người đang ở
  staleInvoiceCount: number // số hóa đơn chưa thu đang đứng tên người khác payer
}

export function RoomOccupants({ roomId, occupants, payerId, explicit, staleInvoiceCount }: Props) {
  const router = useRouter()
  const [saving, setSaving] = useState<string | null>(null)
  const payerName = occupants.find((t) => t.id === payerId)?.full_name ?? ''

  async function syncInvoices() {
    if (!payerId) return
    setSaving('sync')
    const error = await syncUnpaidInvoices(createClient(), roomId, payerId)
    setSaving(null)
    if (error) { toast.error('Lỗi: ' + error); return }
    toast.success(`Đã chuyển ${staleInvoiceCount} hóa đơn chưa thu sang ${payerName}`)
    router.refresh()
  }

  async function choosePayer(tenantId: string) {
    if (tenantId === payerId && explicit) return
    setSaving(tenantId)
    const supabase = createClient()
    const error = await setRoomPayer(supabase, roomId, tenantId)
    setSaving(null)
    if (error) { toast.error('Lỗi: ' + error); return }
    toast.success('Đã đổi người trả tiền')
    router.refresh()
  }

  return (
    <div className="space-y-1">
      {occupants.map((t) => {
        const isPayer = t.id === payerId
        return (
          <div key={t.id} className="flex items-center gap-2 py-1.5 border-b border-green-200 last:border-0">
            <Link href={`/tenants/${t.id}`} className="flex-1 min-w-0 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-sm flex items-center gap-1.5">
                  {t.full_name}
                  {isPayer && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0 rounded-full bg-green-600 text-white">
                      <Wallet className="h-3 w-3" /> Trả tiền
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t.phone} · Từ {new Date(t.start_date).toLocaleDateString('vi-VN')}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </Link>
            {occupants.length > 1 && !isPayer && (
              <button
                type="button"
                onClick={() => choosePayer(t.id)}
                disabled={saving !== null}
                className="text-xs text-green-700 border border-green-300 rounded-md px-2 py-1 hover:bg-green-100 disabled:opacity-50 shrink-0"
              >
                {saving === t.id ? '...' : 'Chọn trả tiền'}
              </button>
            )}
          </div>
        )
      })}
      {occupants.length > 1 && !explicit && (
        <p className="text-xs text-muted-foreground pt-1">
          Chưa chọn người trả tiền — đang tự lấy người vào ở sớm nhất.
        </p>
      )}
      {staleInvoiceCount > 0 && payerId && (
        <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 space-y-1.5">
          <p className="text-xs text-amber-800">
            Có <b>{staleInvoiceCount}</b> hóa đơn chưa thu đang đứng tên người khác, không phải <b>{payerName}</b>.
          </p>
          <button
            type="button"
            onClick={syncInvoices}
            disabled={saving !== null}
            className="w-full text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-md px-2 py-1.5 disabled:opacity-50"
          >
            {saving === 'sync' ? 'Đang cập nhật...' : `Chuyển hóa đơn sang ${payerName}`}
          </button>
        </div>
      )}
    </div>
  )
}
