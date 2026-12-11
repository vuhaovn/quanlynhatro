'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

interface Props {
  invoiceId: string
  payerId: string
  payerName: string
}

/** Hóa đơn đang đứng tên người khác với người trả tiền hiện tại của phòng → cho đổi sang. */
export function ReassignPayer({ invoiceId, payerId, payerName }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.from('invoices').update({ tenant_id: payerId }).eq('id', invoiceId)
    setLoading(false)
    if (error) { toast.error('Lỗi: ' + error.message); return }
    toast.success(`Đã đổi hóa đơn sang ${payerName}`)
    router.refresh()
  }

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 space-y-2">
      <p className="text-sm text-amber-800">
        Người trả tiền hiện tại của phòng là <b>{payerName}</b>, khác với người trên hóa đơn này.
      </p>
      <Button size="sm" className="w-full bg-amber-600 hover:bg-amber-700" onClick={handleClick} disabled={loading}>
        {loading ? 'Đang cập nhật...' : `Đổi hóa đơn sang ${payerName}`}
      </Button>
    </div>
  )
}
