import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { Room, Tenant } from '@/types/database'
import { RoomForm } from '../_components/room-form'
import { RoomActions } from '../_components/room-actions'
import { RoomOccupants } from '../_components/room-occupants'
import { pickPayer } from '@/lib/payer'

export default async function RoomDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [roomRes, tenantRes, unpaidRes] = await Promise.all([
    supabase.from('rooms').select('*').eq('id', id).single(),
    supabase.from('tenants').select('*').eq('room_id', id).eq('is_active', true).order('start_date'),
    supabase.from('invoices').select('tenant_id').eq('room_id', id).eq('is_paid', false),
  ])

  if (!roomRes.data) notFound()

  const room = roomRes.data as Room
  const occupants = (tenantRes.data ?? []) as Tenant[]
  const payer = pickPayer(room.payer_tenant_id, occupants)
  const explicitPayer = !!room.payer_tenant_id && occupants.some((t) => t.id === room.payer_tenant_id)
  // Hóa đơn chưa thu còn đứng tên người khác (tạo trước khi đổi payer / người cũ đã rời)
  const staleInvoiceCount = payer
    ? ((unpaidRes.data ?? []) as { tenant_id: string }[]).filter((i) => i.tenant_id !== payer.id).length
    : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/rooms" className="text-muted-foreground hover:text-foreground transition-colors">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-bold">{room.name}</h1>
          <Badge
            variant={room.status === 'rented' ? 'default' : 'outline'}
            className={room.status === 'rented' ? 'bg-green-500 hover:bg-green-600 text-xs mt-0.5' : 'text-xs mt-0.5'}
          >
            {room.status === 'rented' ? 'Đang thuê' : 'Trống'}
          </Badge>
        </div>
      </div>

      {/* Current tenant */}
      {occupants.length > 0 && (
        <Card className="border-green-200 bg-green-50">
          <CardHeader className="px-4 pt-4 pb-1">
            <CardTitle className="text-sm text-green-700">
              Người đang thuê{occupants.length > 1 ? ` (${occupants.length})` : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <RoomOccupants
              roomId={room.id}
              occupants={occupants}
              payerId={payer?.id ?? null}
              explicit={explicitPayer}
              staleInvoiceCount={staleInvoiceCount}
            />
          </CardContent>
        </Card>
      )}

      {/* Edit form */}
      <Card>
        <CardHeader className="px-4 pt-4 pb-2">
          <CardTitle className="text-sm text-muted-foreground">Chỉnh sửa thông tin</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <RoomForm room={room} />
        </CardContent>
      </Card>

      {/* Danger zone */}
      <RoomActions roomId={room.id} hasActiveTenant={occupants.length > 0} />
    </div>
  )
}
