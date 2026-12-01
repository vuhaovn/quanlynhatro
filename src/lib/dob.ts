// Ngày sinh cho phép thiếu ngày/tháng (nhiều người chỉ nhớ năm sinh).
// Lưu DB (cột text) dạng ISO rút gọn: "YYYY" | "YYYY-MM" | "YYYY-MM-DD"
// Hiển thị / nhập dạng Việt Nam:       "YYYY" | "MM/YYYY" | "DD/MM/YYYY"

function validYear(y: number): boolean {
  return y >= 1900 && y <= new Date().getFullYear()
}

function validDay(y: number, m: number, d: number): boolean {
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/**
 * Parse chuỗi người dùng nhập → giá trị lưu DB.
 * - ''           → null (bỏ trống)
 * - không hợp lệ → undefined
 * Chấp nhận: 1990 · 3/1990 · 15/3/1990 (dấu / - . , hoặc khoảng trắng), số liền 031990 · 15031990,
 * và ISO 1990-03-15
 */
export function parseDob(input: string): string | null | undefined {
  const s = input.trim()
  if (!s) return null

  // ISO có sẵn (dữ liệu cũ / Excel)
  const m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/)
  if (m) return build(+m[1], +m[2], m[3] ? +m[3] : undefined)

  const parts = s.split(/[\/\-.,\s]+/).filter(Boolean)
  if (!parts.every((p) => /^\d+$/.test(p))) return undefined

  // Chỉ gõ số liền (bàn phím số trên điện thoại không có "/"): độ dài quyết định định dạng
  // 4 số → yyyy · 6 số → mmyyyy · 8 số → ddmmyyyy
  if (parts.length === 1) {
    const p = parts[0]
    if (p.length === 4) return build(+p)
    if (p.length === 6) return build(+p.slice(2), +p.slice(0, 2))
    if (p.length === 8) return build(+p.slice(4), +p.slice(2, 4), +p.slice(0, 2))
    return undefined
  }
  if (parts.length === 2) return build(+parts[1], +parts[0])
  if (parts.length === 3) return build(+parts[2], +parts[1], +parts[0])
  return undefined

  function build(y: number, mo?: number, d?: number): string | undefined {
    if (!validYear(y)) return undefined
    if (mo === undefined) return String(y)
    if (mo < 1 || mo > 12) return undefined
    const mm = String(mo).padStart(2, '0')
    if (d === undefined) return `${y}-${mm}`
    if (!validDay(y, mo, d)) return undefined
    return `${y}-${mm}-${String(d).padStart(2, '0')}`
  }
}

/** Giá trị DB → chuỗi hiển thị kiểu Việt Nam */
export function formatDob(value: string | null | undefined): string {
  if (!value) return ''
  const [y, m, d] = value.slice(0, 10).split('-')
  if (y && m && d) return `${d}/${m}/${y}`
  if (y && m) return `${m}/${y}`
  return y ?? ''
}
