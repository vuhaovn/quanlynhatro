import { Invoice, Room, Settings } from '@/types/database'

export type InvoiceWithRoom = Invoice & { room: Pick<Room, 'name' | 'floor'> | null }

export function sortInvoices<T extends InvoiceWithRoom>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const za = a.room?.floor ?? 0, zb = b.room?.floor ?? 0
    if (za !== zb) return za - zb
    return (a.room?.name ?? '').localeCompare(b.room?.name ?? '', 'vi', { numeric: true })
  })
}

export function buildVietQrUrl(
  settings: Settings,
  amount: number,
  room: { name: string; floor: number | null },
  month: number,
  year: number,
): string | null {
  if (!settings.bank_bin || !settings.bank_account) return null
  const roomPart = room.floor ? `K${room.floor} P${room.name}` : `P${room.name}`
  const addInfo = `${roomPart} T${month}/${year}`
  const params = new URLSearchParams({ amount: amount.toString(), addInfo })
  if (settings.bank_owner) params.set('accountName', settings.bank_owner)
  return `https://img.vietqr.io/image/${settings.bank_bin}-${settings.bank_account}-qr_only.jpg?${params}`
}
