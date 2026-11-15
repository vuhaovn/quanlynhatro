import { NextResponse, type NextRequest } from 'next/server'

// Chống Supabase free tier pause (pause nếu không có hoạt động DB trong 7 ngày).
// Được gọi bởi:
//   - Vercel Cron (vercel.json) — mỗi ngày 0h UTC, user-agent "vercel-cron/..."
//   - GitHub Actions (.github/workflows/keep-alive.yml) — dự phòng, ?source=github
// Mỗi lần ping gọi RPC keep_alive_ping() → INSERT thật vào bảng keep_alive_log
// (xem supabase/keep-alive.sql). Nếu RPC chưa được tạo → fallback SELECT settings.
export const dynamic = 'force-dynamic'

function detectSource(request: NextRequest): string {
  const ua = request.headers.get('user-agent') ?? ''
  if (ua.startsWith('vercel-cron')) return 'vercel-cron'
  const q = request.nextUrl.searchParams.get('source')
  if (q && /^[a-z0-9-]{1,32}$/i.test(q)) return q
  return 'manual'
}

export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const source = detectSource(request)
  const at = new Date().toISOString()

  if (!url || !key) {
    console.error('[keep-alive] missing Supabase env vars')
    return NextResponse.json({ ok: false, error: 'missing env', source, at }, { status: 500 })
  }

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  }

  let method = 'rpc'
  let res: Response
  try {
    res = await fetch(`${url}/rest/v1/rpc/keep_alive_ping`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_source: source }),
      cache: 'no-store',
    })

    if (!res.ok) {
      // RPC chưa tạo (chưa chạy supabase/keep-alive.sql) → vẫn tạo hoạt động DB bằng SELECT
      method = 'select'
      res = await fetch(`${url}/rest/v1/settings?select=id&limit=1`, {
        headers,
        cache: 'no-store',
      })
    }
  } catch (err) {
    console.error('[keep-alive] fetch failed', { source, err: String(err) })
    return NextResponse.json({ ok: false, error: 'fetch failed', source, at }, { status: 502 })
  }

  const body = { ok: res.ok, status: res.status, method, source, at }
  if (res.ok) {
    console.log('[keep-alive] ok', body)
  } else {
    console.error('[keep-alive] supabase error', body)
  }

  // Trả lỗi thật (502) để Vercel Cron / GitHub Actions hiện "failed" khi Supabase có vấn đề
  return NextResponse.json(body, { status: res.ok ? 200 : 502 })
}
