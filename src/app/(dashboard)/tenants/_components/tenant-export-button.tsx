'use client'

import { Button } from '@/components/ui/button'
import { Download } from 'lucide-react'
import * as XLSX from 'xlsx'
import { Tenant, Room } from '@/types/database'
import { formatDob } from '@/lib/dob'

type TenantWithRoom = Tenant & { room: Pick<Room, 'name' | 'floor'> | null }

interface Props {
  active: TenantWithRoom[]
  inactive: TenantWithRoom[]
  payerIds: string[]
}

// YYYY-MM-DD → DD/MM/YYYY (import-form đọc được định dạng này)
function fmtDate(d: string | null): string {
  if (!d) return ''
  const [y, m, day] = d.slice(0, 10).split('-')
  return y && m && day ? `${day}/${m}/${y}` : d
}

function tempResidence(v: boolean | null): string {
  if (v === true) return 'Có'
  if (v === false) return 'Không'
  return ''
}

// Tên cột trùng với keyword của trang Import → file xuất ra có thể import lại
function buildRows(list: TenantWithRoom[], withEndDate: boolean, payerSet: Set<string> = new Set()) {
  return list.map((t, i) => ({
    'STT': i + 1,
    'Họ và tên': t.full_name,
    'Giới tính': t.gender ?? '',
    'Ngày tháng năm sinh': formatDob(t.date_of_birth),
    'Số CCCD': t.cccd,
    'Số điện thoại': t.phone,
    'Hộ khẩu thường trú': t.hometown ?? '',
    'Nơi làm việc': t.workplace ?? '',
    'Công việc': t.occupation ?? '',
    'Dân tộc': t.ethnicity ?? '',
    'Tôn giáo': t.religion ?? '',
    'Số phòng': t.room?.name ?? '',
    'Thời gian bắt đầu ở': fmtDate(t.start_date),
    'Đăng ký tạm trú': tempResidence(t.temp_residence),
    'Tiền cọc': t.deposit,
    ...(withEndDate ? {} : { 'Người đại diện': payerSet.has(t.id) ? 'x' : '' }),
    ...(withEndDate ? { 'Khu': t.room?.floor ?? '', 'Ngày rời': fmtDate(t.end_date) } : {}),
  }))
}

function makeSheet(rows: ReturnType<typeof buildRows>) {
  const ws = XLSX.utils.json_to_sheet(rows)
  const headers = rows.length > 0 ? Object.keys(rows[0]) : []
  // Format tiền cọc có dấu phân cách ngàn, giữ nguyên kiểu số
  const depositIdx = headers.indexOf('Tiền cọc')
  if (depositIdx >= 0) {
    const col = XLSX.utils.encode_col(depositIdx)
    for (let r = 2; r <= rows.length + 1; r++) {
      const cell = ws[`${col}${r}`]
      if (cell && cell.t === 'n') {
        cell.z = '#,##0'
        delete cell.w
      }
    }
  }
  // Độ rộng cột theo nội dung dài nhất
  ws['!cols'] = headers.map((h) => ({
    wch: Math.min(40, Math.max(h.length, ...rows.map((r) => String(r[h as keyof typeof r] ?? '').length)) + 2),
  }))
  return ws
}

export function TenantExportButton({ active, inactive, payerIds }: Props) {
  const handleExport = () => {
    const payerSet = new Set(payerIds)
    const workbook = XLSX.utils.book_new()

    // Mỗi khu 1 sheet (active đã được sort theo khu → phòng ở page.tsx)
    const zoneGroups = new Map<number | null, TenantWithRoom[]>()
    for (const t of active) {
      const zone = t.room?.floor ?? null
      const list = zoneGroups.get(zone) ?? []
      list.push(t)
      zoneGroups.set(zone, list)
    }
    for (const [zone, list] of zoneGroups) {
      XLSX.utils.book_append_sheet(workbook, makeSheet(buildRows(list, false, payerSet)), zone != null ? `Khu ${zone}` : 'Chưa gán phòng')
    }

    if (inactive.length > 0) {
      XLSX.utils.book_append_sheet(workbook, makeSheet(buildRows(inactive, true)), 'Đã rời')
    }

    if (workbook.SheetNames.length === 0) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([]), 'Trống')
    }

    const now = new Date()
    const dateStr = `${String(now.getDate()).padStart(2, '0')}_${String(now.getMonth() + 1).padStart(2, '0')}_${now.getFullYear()}`
    XLSX.writeFile(workbook, `Danh_Sach_Nguoi_Thue_${dateStr}.xlsx`)
  }

  return (
    <Button size="sm" variant="outline" className="gap-1.5" onClick={handleExport}>
      <Download className="h-4 w-4" />
      <span className="hidden sm:inline">Xuất Excel</span>
    </Button>
  )
}
