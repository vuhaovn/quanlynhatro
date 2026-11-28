import { createClient } from '@/lib/supabase/server'
import { Button } from '@/components/ui/button'
import { FileUp, Plus, Users } from 'lucide-react'
import Link from 'next/link'
import { Tenant, Room } from '@/types/database'
import { TenantsList } from './_components/tenants-list'
import { TenantExportButton } from './_components/tenant-export-button'
import { pickPayer } from '@/lib/payer'

type TenantWithRoom = Tenant & { room: Pick<Room, 'name' | 'floor' | 'payer_tenant_id'> | null }

export default async function TenantsPage() {
  const supabase = await createClient()
  const { data } = await supabase
    .from('tenants')
    // !room_id: tenants↔rooms có 2 FK (tenants.room_id + rooms.payer_tenant_id) → phải chỉ rõ FK, không PostgREST báo lỗi ambiguous
    .select('*, room:rooms!room_id(name, floor, payer_tenant_id)')
    .order('full_name')

  // Sắp xếp theo khu → số phòng (numeric) → tên; người chưa gán phòng xếp cuối
  const tenants = ((data ?? []) as TenantWithRoom[]).sort((a, b) => {
    if (!a.room !== !b.room) return a.room ? -1 : 1
    const za = a.room?.floor ?? 0, zb = b.room?.floor ?? 0
    if (za !== zb) return za - zb
    const byRoom = (a.room?.name ?? '').localeCompare(b.room?.name ?? '', 'vi', { numeric: true })
    if (byRoom !== 0) return byRoom
    return a.full_name.localeCompare(b.full_name, 'vi')
  })
  const active = tenants.filter((t) => t.is_active)
  const inactive = tenants.filter((t) => !t.is_active)

  // Người trả tiền của mỗi phòng (chỉ tính phòng có ≥ 2 người — phòng 1 người thì hiển nhiên)
  const byRoom = new Map<string, TenantWithRoom[]>()
  for (const t of active) {
    if (!t.room_id) continue
    byRoom.set(t.room_id, [...(byRoom.get(t.room_id) ?? []), t])
  }
  const payerIds: string[] = []
  for (const occupants of byRoom.values()) {
    if (occupants.length < 2) continue
    const payer = pickPayer(occupants[0].room?.payer_tenant_id, occupants)
    if (payer) payerIds.push(payer.id)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Người thuê</h1>
        <div className="flex gap-2">
          {tenants.length > 0 && <TenantExportButton active={active} inactive={inactive} payerIds={payerIds} />}
          <Link href="/tenants/import">
            <Button size="sm" variant="outline" className="gap-1.5">
              <FileUp className="h-4 w-4" />
              Import
            </Button>
          </Link>
          <Link href="/tenants/new">
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              Thêm
            </Button>
          </Link>
        </div>
      </div>

      {tenants.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Chưa có người thuê nào</p>
          <Link href="/tenants/new">
            <Button variant="outline" size="sm" className="mt-3">
              Thêm người thuê
            </Button>
          </Link>
        </div>
      ) : (
        <TenantsList active={active} inactive={inactive} payerIds={payerIds} />
      )}
    </div>
  )
}
