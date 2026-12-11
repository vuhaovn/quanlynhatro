# CLAUDE.md — Phần Mềm Quản Lý Nhà Trọ

> Tài liệu định hướng dự án. Cập nhật liên tục trong quá trình phát triển.

---

## 1. TỔNG QUAN

Ứng dụng web SaaS giúp **chủ nhà trọ quản lý** hoạt động cho thuê phòng.
**Multi-tenant** — mỗi chủ trọ đăng ký tài khoản riêng, data hoàn toàn tách biệt qua RLS.

**Tech stack:**
- Frontend: Next.js 15 (App Router) + React 19 + TypeScript + Tailwind v4 + shadcn/ui (Base UI)
- Backend & DB: Supabase (PostgreSQL + Auth + Storage)
- Mobile first (bottom nav mobile, sidebar desktop)
- `nextjs-toploader` cho navigation loading indicator
- `xlsx` để parse/xuất file Excel
- `recharts` cho biểu đồ thống kê

---

## 2. NGƯỜI DÙNG

| Vai trò | Mô tả |
|---|---|
| **Chủ trọ** | Đăng ký tài khoản bằng username. Toàn quyền quản lý data của mình. |

- Đăng nhập bằng **username** (không dùng email trực tiếp)
- Username được map thành `username@quanlynhatro.local` trước khi gửi Supabase Auth
- Không có email confirmation (tắt trong Supabase Dashboard → Auth Settings)

---

## 3. TÍNH NĂNG ĐÃ IMPLEMENT

### 3.1 Quản lý Phòng
- Thêm / sửa / xóa phòng
- Thông tin: tên phòng, **khu** (số nhà / dãy), giá thuê/tháng, **tiền cáp mạng/tháng** (per phòng), mô tả
- Trạng thái: **Trống** | **Đang thuê**
- Format tiền VND với dấu phẩy (input type text + formatVND)
- Danh sách phòng **group theo Khu** (Khu 74, Khu 76, Khu 78...)
- **Nhiều người cùng phòng**: 1 phòng có thể có nhiều người thuê cùng lúc
  - Room status chỉ về "Trống" khi người CUỐI CÙNG rời đi
  - Dropdown chọn phòng hiện tất cả phòng (không filter status)
  - Hiển thị: `"Khu 74 - 101"` để phân biệt phòng cùng số khác khu
- **Người trả tiền** (`rooms.payer_tenant_id`): mỗi phòng 1 người đại diện trả tiền
  - Resolve qua `pickPayer()` (`lib/payer.ts`): payer_tenant_id nếu còn ở → không thì người vào sớm nhất
  - Chọn ở: `/rooms/[id]` (nút "Chọn trả tiền" trong `RoomOccupants`) hoặc checkbox trong tenant form
  - Tạo hóa đơn: `invoices.tenant_id` = payer — hóa đơn chỉ hiện 1 người đại diện, muốn đổi thì chọn lại ở `/rooms/[id]`
  - Đổi payer luôn qua `setRoomPayer()` (`lib/payer.ts`): update `rooms.payer_tenant_id` **và** chuyển `tenant_id` của các hóa đơn **chưa thu** của phòng sang người mới (hóa đơn lưu cứng tenant_id lúc tạo → không chuyển thì in/chi tiết vẫn hiện người cũ). Hóa đơn đã thu giữ nguyên
  - Hóa đơn lệch payer (tạo trước khi đổi, người cũ đã rời, phòng 1 người không có nút chọn): `/rooms/[id]` hiện banner "Chuyển hóa đơn sang X" (`syncUnpaidInvoices()`, chỉ hóa đơn chưa thu); `/invoices/[id]` hiện banner `ReassignPayer` đổi riêng hóa đơn đó (kể cả đã thu)
  - Kết thúc hợp đồng / chuyển phòng → clear payer_tenant_id nếu trỏ vào người đó
  - Danh sách người thuê: badge "Trả tiền" (chỉ phòng ≥ 2 người); Excel có cột "Người đại diện"

### 3.2 Quản lý Người Thuê
- Thêm / sửa người thuê
- Thông tin đầy đủ (bộ công an yêu cầu):
  - Họ tên, SĐT, CCCD
  - Giới tính, Ngày sinh (nhập tay: `dd/mm/yyyy`, `mm/yyyy` hoặc chỉ năm — `parseDob`/`formatDob` trong `lib/dob.ts`)
    - Mobile: `inputMode="decimal"` (bàn phím `numeric` của iOS không có "/") — dấu `.`/`,` tự đổi thành "/"; gõ số liền cũng được (4 số = năm, 6 = mmyyyy, 8 = ddmmyyyy), format lại khi blur
  - Hộ khẩu thường trú, Nơi làm việc, Công việc
  - Dân tộc, Tôn giáo
  - Đăng ký tạm trú (Có/Không)
  - Ngày vào, Tiền cọc
- Gán người thuê vào phòng
- **Tái kích hoạt**: khi nhập SĐT/CCCD trùng với tenant cũ (inactive) → banner gợi ý tái kích hoạt thay vì tạo mới
- Kết thúc hợp đồng → lưu `rental_history`, phòng về trạng thái trống (nếu không còn ai)
- Khi kết thúc hợp đồng: hiện bảng tính tiền cọc - hóa đơn chưa thu = hoàn trả
- Danh sách sắp xếp theo **khu → số phòng (numeric) → tên**; người chưa gán phòng ở cuối
- **Xuất Excel** (`TenantExportButton`): mỗi khu 1 sheet người đang thuê + sheet "Đã rời"; tên cột trùng keyword import → file xuất ra import lại được
- **Import từ Excel** (`/tenants/import`): upload .xlsx → preview → import hàng loạt
  - Đọc tất cả sheet cùng lúc
  - Mapping sheet → Khu (tự điền từ tên sheet nếu là số)
  - Match phòng theo **khu + tên phòng** (tránh nhầm khi nhiều khu có cùng số phòng)

### 3.3 Hóa Đơn Hàng Tháng
- Tổng = tiền phòng + điện + nước + tiền rác + tiền cáp mạng
- Giá điện/nước/rác lấy mặc định từ Settings, có thể override từng hóa đơn
- Tiền cáp mạng: lấy từ `rooms.internet_fee` nếu > 0, không thì carry-over từ tháng trước, không thì settings
- **Tạo hàng loạt** (`/invoices/new`): bảng Excel-like, mỗi row = 1 phòng đang thuê
  - Cột sticky trái (Khu · Phòng + tên người thuê) + scroll ngang cho các cột số liệu
  - Checkbox chọn/bỏ từng phòng; cột "= Điện", "= Nước", "Tổng" tự tính real-time
  - Chọn tháng/năm → tự query phòng đã có hóa đơn → đánh dấu "Đã tạo" + disable
  - **Auto-fill từ tháng trước**: khi chọn tháng/năm → query hóa đơn tháng trước → tự điền `electric_start` / `water_start` từ `electric_end` / `water_end`; `internet_fee` theo thứ tự ưu tiên: `room.internet_fee > 0` → carry-over tháng trước → settings; `electric_end` / `water_end` reset về trống để nhập mới
  - Footer bảng hiện tổng **điện** (amber), tổng **nước** (blue), tổng **tiền** (green) — tính real-time theo các phòng được chọn
  - **Chặn hóa đơn âm** (`rowIssues()` trong `invoice-form.tsx`): DB tính `(cuối − đầu) × giá` không chặn số âm, ô "cuối" trống lưu thành 0 → ra âm. Phòng được chọn có lỗi (cuối < đầu, có đầu mà trống cuối, ô bất kỳ < 0) → banner đỏ liệt kê phòng + lỗi, dòng tô đỏ, kWh/m³ âm hiện đỏ; submit bị chặn đến khi sửa hoặc bỏ chọn
  - Submit → batch insert, báo kết quả (X tạo / Y lỗi)
- **Danh sách** (`/invoices`): group theo tháng/năm, tháng mới nhất mở sẵn, các tháng cũ collapsed
  - Filter tabs: Tất cả / Chưa thu / Đã thu
  - Mobile: nhãn phòng hiện 2 dòng ("Khu 74" nhỏ ở trên, "P. 101" ở dưới) để không bị cắt thành "Khu..."; ẩn chữ "Chưa thu" (nút "✓ Đã thu" đã đủ thể hiện). Desktop giữ 1 dòng `Khu 74 · 101`
  - Mỗi group header hiện: số phòng, badge "X chưa thu", tổng tiền tháng
- **In hóa đơn** — một print page duy nhất `/invoices/print`, 2 hóa đơn/tờ A4
  - `?month=X&year=Y` → in tất cả hóa đơn tháng đó
  - `?ids=id1,id2,...` → in các hóa đơn được chọn (fetch `.in("id", [...])`)
  - Nút "In" trên `/invoices/[id]` mở `/invoices/print?ids={id}` — không còn `window.print()` riêng
  - Nút "In tháng" → dialog chọn tháng/năm → mở tab mới
  - Checkbox luôn hiện trước mỗi phòng (+ checkbox chọn cả tháng ở group header) → thanh nổi dưới đáy hiện **tổng tiền các phòng đã chọn** (tách Chưa thu / Đã thu nếu lẫn, số tháng nếu chọn nhiều tháng) + nút In mở print với `?ids=`
- **Xuất Excel** (`ExcelExportButton`): nút → dialog chọn tháng/năm → xuất `.xlsx`
  - Dữ liệu giữ nguyên số (không `fmt()`), dùng `cell.z = '#,##0'` để format hiển thị trong Excel
  - Dùng generated columns (`electric_total`, `water_total`, `total_amount`) thay vì tính lại
  - **Chia theo khu**: sheet "Tổng hợp" (mỗi khu 1 dòng: số HĐ, tiền phòng, kWh, điện, m³, nước, rác, mạng, tổng) + mỗi khu 1 sheet chi tiết riêng, mỗi sheet có dòng TỔNG CỘNG
  - CSS class `invoice-slip` (**148mm** height) + `invoice-pair` (page-break)
  - `invoice-cut` class = `height:0; border-top: 1px dashed` — cut line giữa 2 slip, không thêm chiều cao
  - Page dùng `<style>` tag inline để override body/main padding khi in
  - **QR code** in bên phải (cột riêng, `width: 115px screen / 62mm print`), bảng phí bên trái
  - QR ưu tiên: VietQR động (có sẵn số tiền + số phòng) → static image fallback → text ngân hàng
- **Chi tiết hóa đơn** (`/invoices/[id]`): hiển thị QR thanh toán trên màn hình (dưới breakdown card)
- **Dashboard** hiển thị bar chart (`StatsChart`) Điện/Nước/Tổng theo tháng — tất cả năm, có year selector
  - Kèm bảng **"Theo khu — tháng gần nhất có hóa đơn"**: Khu / Điện / Nước / Chưa thu / Tổng + footer, link sang /statistics
- Đánh dấu đã thu / chưa thu

### 3.4 Thống Kê (`/statistics`)
- **Year selector** — pill buttons, đồng bộ toàn bộ trang
- **4 summary cards**: Đã thu (green) · Chưa thu (orange) · Tổng kWh (amber) · Tổng m³ (blue)
- **Bar chart** (`StatsChart` controlled mode) — Điện/Nước/Tổng theo 12 tháng của năm đang chọn
- **Bảng theo khu** — mỗi khu 1 dòng: HĐ / Điện (+kWh) / Nước (+m³) / Đã thu / Chưa thu / Tổng; footer tổng cộng
  - Có **Select chọn tháng** trong header card (Cả năm / Tháng 1..12 — chỉ hiện tháng có dữ liệu); mặc định = tháng gần nhất có dữ liệu; `ZoneDetail` aggregate theo năm+tháng+khu, client tự gộp khi xem "Cả năm"; đổi năm → nhảy về tháng gần nhất của năm đó
- **Bảng chi tiết** — 12 tháng × cột: HĐ / Đã thu / Chưa thu / Tổng; footer tổng cộng
- Server aggregate toàn bộ invoices (join `rooms(floor)`) → 3 dataset: `MonthStat[]` (chart) + `MonthDetail[]` (cards + bảng tháng) + `ZoneDetail[]` (bảng khu)

### 3.5 Cài Đặt
- Giá điện (đ/kWh), giá nước (đ/m³), tiền rác (đ/tháng), cáp mạng mặc định (đ/tháng — fallback khi phòng không set)
- Thông tin ngân hàng (tên NH, số TK, chủ TK, **mã VietQR**)
- **VietQR động**: nhập `bank_bin` (vd: `VCB`, `TCB`, `MB`) + `bank_account` → QR trên hóa đơn tự điền sẵn số tiền + nội dung (`"K{floor} P{name} T{month}/{year}"`)
  - Helper `buildVietQrUrl()` trong `invoices/_utils.ts` — dùng API `img.vietqr.io/image/{bin}-{acc}-qr_only.jpg`
  - Ưu tiên VietQR động > static image (`qr_image_url`) > text ngân hàng
- **QR code tĩnh** (fallback): upload ảnh → lưu vào Supabase Storage bucket `qr-images`, URL lưu vào `settings.qr_image_url`
  - Path: `{user_id}/qr.{ext}` (upsert — mỗi user 1 file)
  - Hiển thị preview trong settings; nút Thay ảnh / Xóa
- Mỗi user có 1 row settings riêng (upsert theo `user_id`)

### 3.6 Auth
- `/login` — đăng nhập bằng username + password
- `/register` — đăng ký username + password + confirm, tự tạo settings row mặc định
- `/register` và `/login` được whitelist trong middleware (không redirect)

---

## 4. DATABASE SCHEMA

```sql
-- Phòng
rooms (
  id, user_id,
  name, floor, price, internet_fee, description, status,  -- floor = số khu (74, 76, 78...), internet_fee per phòng (0 = không dùng)
  payer_tenant_id,                           -- FK tenants, on delete set null — người trả tiền (supabase/payer.sql)
  created_at
)

-- Người thuê
tenants (
  id, user_id,
  full_name, phone, cccd, room_id,
  start_date, end_date, is_active, deposit,
  -- Thông tin nhân thân (bộ công an)
  gender, date_of_birth,                     -- TEXT: "YYYY" | "YYYY-MM" | "YYYY-MM-DD" (supabase/dob-text.sql) — parse/format qua lib/dob.ts
  hometown, workplace, occupation,
  ethnicity, religion,
  temp_residence,                            -- boolean
  created_at
)

-- Hóa đơn tháng
invoices (
  id, user_id, room_id, tenant_id, month, year,
  room_price,
  electric_start, electric_end, electric_price, electric_total [generated],
  water_start, water_end, water_price, water_total [generated],
  garbage_fee, internet_fee,
  total_amount [generated = room + electric + water + garbage + internet],
  is_paid, paid_at, note,
  created_at,
  unique(room_id, month, year)
)

-- Lịch sử thuê (snapshot khi khách rời)
rental_history (
  id, user_id, room_id,
  tenant_name, tenant_phone, tenant_cccd,
  start_date, end_date,
  created_at
)

-- Cài đặt (1 row / user)
settings (
  id, user_id [unique],
  electric_price, water_price, garbage_fee, internet_fee,
  bank_name, bank_account, bank_owner, bank_bin, qr_image_url,
  updated_at
)
```

**RLS:** tất cả bảng dùng policy `user_id = auth.uid()` — mỗi user chỉ thấy data của mình.

---

## 5. CẤU TRÚC THƯ MỤC

```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   └── (dashboard)/
│       ├── layout.tsx                    # Chỉ render <DashboardShell> (server)
│       ├── loading.tsx
│       ├── page.tsx                      # Dashboard / Tổng quan
│       ├── _components/
│       │   └── stats-chart.tsx           # Client: recharts bar chart, controlled/uncontrolled year
│       ├── rooms/                        # Quản lý phòng
│       │   ├── loading.tsx
│       │   ├── page.tsx                  # Grid 3 cột, group theo Khu
│       │   ├── new/
│       │   ├── [id]/
│       │   └── _components/
│       │       ├── room-form.tsx         # Label "Khu" thay vì "Tầng"
│       │       └── room-actions.tsx
│       ├── tenants/                      # Quản lý người thuê
│       │   ├── loading.tsx
│       │   ├── page.tsx
│       │   ├── new/
│       │   ├── [id]/
│       │   ├── import/                   # Import từ Excel
│       │   │   ├── page.tsx             # Server component, fetch rooms
│       │   │   └── import-form.tsx      # Client, parse xlsx + zone mapping
│       │   └── _components/
│       │       ├── tenant-form.tsx       # Có logic tái kích hoạt + fields mới
│       │       ├── tenant-actions.tsx    # Kết thúc hợp đồng + tính cọc
│       │       └── tenants-list.tsx      # Client: search + compact rows + collapsed inactive
│       ├── invoices/                     # Hóa đơn
│       │   ├── loading.tsx
│       │   ├── page.tsx
│       │   ├── new/
│       │   │   └── page.tsx             # Server: fetch rooms+tenants+settings → InvoiceForm
│       │   ├── [id]/
│       │   │   ├── page.tsx             # Chi tiết hóa đơn (không có print view riêng)
│       │   │   └── invoice-actions.tsx  # Client: đánh dấu thu/chưa thu, xóa, nút In → print?ids=
│       │   ├── print/                    # In hàng loạt (?month=&year=)
│       │   │   ├── page.tsx             # Server: 2 hóa đơn/A4, QR bên phải
│       │   │   └── print-trigger.tsx    # Client, auto window.print()
│       │   ├── _utils.ts                 # Shared: InvoiceWithRoom type + sortInvoices()
│       │   └── _components/
│       │       ├── invoice-form.tsx      # Client: bảng Excel-like, bulk create
│       │       ├── invoice-list.tsx      # Client: group theo tháng, filter tabs, checkbox print
│       │       ├── print-button.tsx      # Dialog chọn tháng/năm → mở tab print
│       │       └── excel-export-button.tsx # Dialog chọn tháng/năm → xuất .xlsx (sheet Tổng hợp + 1 sheet/khu)
│       ├── statistics/                   # Thống kê
│       │   ├── page.tsx                  # Server: aggregate invoices → MonthStat[] + MonthDetail[] + ZoneDetail[]
│       │   └── _components/
│       │       └── statistics-view.tsx   # Client: year selector, cards, chart, bảng theo khu (select tháng), bảng chi tiết
│       └── settings/                     # Cài đặt
│           ├── page.tsx
│           ├── settings-form.tsx         # Giá + bank info + QR upload
│           └── logout-button.tsx         # Chỉ hiện trên mobile
├── components/
│   ├── ui/
│   │   ├── password-input.tsx            # Toggle show/hide password
│   │   └── ...shadcn components
│   └── shared/
│       ├── dashboard-shell.tsx           # Client: quản lý collapsed state sidebar
│       ├── sidebar.tsx                   # Desktop nav + toggle button (collapsed/expanded)
│       └── bottom-nav.tsx               # Mobile nav (safe area inset)
├── lib/
│   ├── supabase/client.ts
│   ├── supabase/server.ts
│   └── utils.ts
├── middleware.ts                          # Auth guard, whitelist /login /register
└── types/database.ts
```

---

## 6. CÁC LƯU Ý KỸ THUẬT QUAN TRỌNG

### Supabase
- **Keep-alive chống pause free tier**: Supabase pause project sau 7 ngày không có hoạt động DB. 2 lớp ping:
  1. **Vercel Cron** (`vercel.json`, 0h UTC hằng ngày) → `/api/keep-alive`
  2. **GitHub Actions** (`.github/workflows/keep-alive.yml`, 12h UTC hằng ngày) → `/api/keep-alive?source=github` + ping thẳng Supabase nếu có secrets `SUPABASE_URL`/`SUPABASE_ANON_KEY`; tự gọi API enable workflow để không bị GitHub tắt sau 60 ngày
  - Route gọi RPC `keep_alive_ping(p_source)` (`supabase/keep-alive.sql`, security definer) → INSERT vào `keep_alive_log` (giữ 90 ngày, chống spam 5 phút/source); fallback SELECT `settings` nếu RPC chưa có. Trả **502** khi Supabase lỗi để cron hiện failed
  - Kiểm tra lịch sử ping: `select source, pinged_at from keep_alive_log order by pinged_at desc limit 30;`
  - Middleware matcher đã loại trừ `/api` để cron không bị redirect về `/login`.
- Client **không typed** với Database generic (tránh lỗi `never`) — cast kết quả thủ công: `data as Room[]`
- Query có **join** (vd `room:rooms(floor)`) phải cast qua `as unknown as {...}[]` — cast thẳng sẽ lỗi type mismatch
- **tenants ↔ rooms có 2 FK** (`tenants.room_id` + `rooms.payer_tenant_id`) → join giữa 2 bảng này PHẢI chỉ rõ FK: `room:rooms!room_id(...)` (từ tenants) hoặc `tenants!room_id(...)` (từ rooms). Không chỉ rõ → PostgREST lỗi `PGRST201`, query trả data rỗng
- Zod v4: dùng `.issues` không phải `.errors` trên ZodError
- Generated columns (`electric_total`, `water_total`, `total_amount`) — loại khỏi Insert type
- Settings dùng `upsert` với `onConflict: 'user_id'`
- Multi-tenant: mọi INSERT phải thêm `user_id: user!.id` (lấy từ `supabase.auth.getUser()`)

### Next.js
- `router.refresh()` phải gọi **trước** `router.push()` — ngược lại cache không được invalidate đúng
- `loading.tsx` có ở tất cả route để hiện skeleton khi navigate
- `viewportFit: "cover"` trong viewport config — bắt buộc cho iOS safe area
- **useState type annotation phải khai báo ĐẦY ĐỦ tất cả fields** — nếu initial value có field không có trong type → Vercel build lỗi `Object literal may only specify known properties`

### Dashboard Layout
- **`DashboardShell`** (`components/shared/dashboard-shell.tsx`) là client component duy nhất bọc toàn bộ dashboard layout — quản lý `collapsed` state của sidebar
- `layout.tsx` chỉ render `<DashboardShell>{children}</DashboardShell>` (server component thuần)
- Sidebar nhận props `collapsed` + `onToggle` — không có internal state
- Khi collapsed: sidebar `w-14` (icon only), main `md:pl-14`; khi expanded: `w-56`, `md:pl-56`
- **Không có `max-w-3xl`** trên inner div của layout — content full width; các trang tự giới hạn nếu cần
- Children (server components) vẫn render phía server đúng cách dù parent là client component — đây là pattern hợp lệ của Next.js App Router

### UI / UX
- **Base UI Select**: `SelectValue` render raw value (UUID) — luôn dùng custom `<span>` trong `SelectTrigger` thay vì `<SelectValue>`
- **Base UI Select `onValueChange`**: `v` có type `string | null` — luôn dùng `(!v || v === 'none') ? '' : v` thay vì `v === 'none' ? '' : v` để tránh lỗi TypeScript
- **Format VND**: dùng `formatVND()` helper (strip non-digits → thêm dấu phẩy mỗi 3 số) cho tất cả input tiền
- **Hiển thị tiền**: luôn hiện số chính xác `toLocaleString('vi-VN')` — KHÔNG rút gọn kiểu `1.2tr`/`350k` (user yêu cầu khớp với số trong Excel). Ngoại lệ duy nhất: nhãn trục Y của chart (`fmtY` trong stats-chart) vì không đủ chỗ, tooltip vẫn hiện số đầy đủ
- **iOS safe area**: bottom nav có `paddingBottom: env(safe-area-inset-bottom)`, main content có `calc(5rem + env(safe-area-inset-bottom))`
- **Print đơn lẻ**: `@page { margin: 0 }` + `body { padding: 12mm }` (globals.css)
- **Print hàng loạt**: page tự override bằng `<style>` tag inline — override `body/main padding`, `main > div max-width`
  - `invoice-slip` height = **148mm** (không phải 148.5mm) + `overflow: hidden` — tránh tràn trang
  - `invoice-cut` class = cut line giữa 2 slip: `height: 0; border-top: 1px dashed` — không thêm chiều cao
  - **KHÔNG dùng `border-b` trên slip** — sẽ tạo trang trắng thừa ở cuối
  - `@page { margin: 0 }` khai báo lại trong `<style>` tag của print page (belt-and-suspenders)
  - QR print size: 58mm × 58mm (override qua `.qr-img` trong `@media print`)
  - **Mobile responsive**: header + body dùng `flex-col` trên mobile, `sm:flex-row` trên tablet+, `print:flex-row` khi in — QR column có `border-t` trên mobile, `border-l` trên sm+/print
- **Font size base**: `html { font-size: 18px }` trong globals.css — tất cả rem scale theo đây

### Supabase Storage (QR Code)
- Bucket: `qr-images` — **public bucket**, cần tạo thủ công trong Supabase Dashboard
- Upload path: `{user_id}/qr.{ext}` — upsert (`{ upsert: true }`), mỗi user chỉ có 1 file
- 4 RLS policies cần tạo trên `storage.objects`:
  ```sql
  -- INSERT: auth user upload vào folder của mình
  WITH CHECK (bucket_id = 'qr-images' AND auth.uid()::text = (storage.foldername(name))[1])
  -- UPDATE: auth user ghi đè file của mình
  USING (bucket_id = 'qr-images' AND auth.uid()::text = (storage.foldername(name))[1])
  -- SELECT: public read
  USING (bucket_id = 'qr-images')
  -- DELETE: auth user xóa file của mình
  USING (bucket_id = 'qr-images' AND auth.uid()::text = (storage.foldername(name))[1])
  ```
- URL lưu vào `settings.qr_image_url` qua upsert; bust cache bằng `?t={Date.now()}` khi preview

### StatsChart (`_components/stats-chart.tsx`)
- **Uncontrolled** (dashboard): không truyền `year`/`onYearChange` → tự quản lý year selector bên trong
- **Controlled** (statistics): truyền `year` + `onYearChange` → ẩn year pills bên trong, để parent đồng bộ với cards và bảng
- Export `type MonthStat` — dùng chung cho cả dashboard và statistics page

### Invoices — shared utils
- `invoices/_utils.ts` export `type InvoiceWithRoom`, `sortInvoices<T>()`, và `buildVietQrUrl()` — dùng chung cho `invoice-list`, `print/page`, `excel-export-button`, `page.tsx`, `[id]/page.tsx`
- Supabase không tự sort → luôn gọi `sortInvoices()` trước khi render hoặc export (sort theo `floor` → tên phòng numeric)
- `buildVietQrUrl(settings, amount, room, month, year)` → trả về URL VietQR hoặc `null` nếu thiếu `bank_bin`/`bank_account`

### Excel Export (`xlsx` library)
- Money columns phải là **số thực** (không dùng `toLocaleString`) để Excel SUM được
- Dùng `cell.z = '#,##0'; delete cell.w` để format hiển thị có dấu phân cách ngàn
- Dùng generated columns từ DB (`electric_total`, `water_total`, `total_amount`) — không tính lại thủ công

### Import Excel
- Dùng thư viện `xlsx` (đã cài)
- Parse phía client với `FileReader` + `XLSX.read(..., { cellDates: true })`
- Match cột theo **keyword trong tên header** (không theo thứ tự cột)
- Match phòng theo **khu (floor) + tên phòng** — tránh nhầm khi nhiều khu có cùng số phòng
- Ngày tháng: xử lý cả JS Date object (cellDates), DD/MM/YYYY, YYYY-MM-DD
- `Đăng ký tạm trú`: parse "Có" → `true`, "Không" → `false`, còn lại → `null`

---

## 7. MAPPING EXCEL → DB (Import người thuê)

| Cột Excel | Field DB | Ghi chú |
|---|---|---|
| Họ và tên | `full_name` | keyword: `họ và tên`, `họ tên`, `tên` |
| Giới tính | `gender` | keyword: `giới tính` |
| Ngày tháng năm sinh | `date_of_birth` | keyword: `ngày tháng năm sinh`, `ngày sinh`, `sinh` |
| Số CCCD | `cccd` | keyword: `cccd`, `cmnd`, `căn cước` |
| Số điện thoại | `phone` | keyword: `điện thoại`, `sdt` |
| Hộ khẩu thường trú | `hometown` | keyword: `hộ khẩu`, `thường trú`, `địa danh` |
| Nơi làm việc | `workplace` | keyword: `nơi làm việc`, `công ty` |
| Công việc | `occupation` | keyword: `công việc` |
| Dân tộc | `ethnicity` | keyword: `dân tộc` |
| Tôn giáo | `religion` | keyword: `tôn giáo` |
| Số phòng | `room_id` | keyword: `số phòng`, `phòng` — match theo khu + tên |
| Thời gian bắt đầu ở | `start_date` | keyword: `thời gian`, `bắt đầu`, `ngày vào` |
| Đăng ký tạm trú | `temp_residence` | keyword: `tạm trú` — Có/Không → boolean |
| STT | *(bỏ qua)* | |

---

## 8. LUỒNG SỬ DỤNG CHÍNH

```
1. Đăng ký tài khoản
   └── /register → nhập username + password → tự tạo settings mặc định

2. Cài đặt ban đầu
   └── /settings → nhập giá điện, nước, rác, mạng, thông tin ngân hàng, upload QR code

3. Thêm phòng
   └── /rooms/new → tên phòng, khu (số nhà), giá thuê

4. Có khách thuê
   └── /tenants/new → nhập thông tin đầy đủ → gán phòng → phòng chuyển "Đang thuê"
   └── Nếu khách cũ quay lại → hệ thống gợi ý tái kích hoạt
   └── Hoặc import hàng loạt từ Excel: /tenants → Import → upload file

5. Cuối tháng
   └── /invoices/new → bảng tất cả phòng đang thuê → nhập điện/nước từng dòng → tạo tất cả 1 lần
   └── In PDF đơn lẻ từ /invoices/[id] (có QR nếu đã cài)
   └── Hoặc "In tháng" → chọn tháng/năm → /invoices/print → in tất cả 2/trang A4 (có QR)

6. Khách trả tiền
   └── Đánh dấu hóa đơn "Đã thanh toán"

7. Khách chuyển đi
   └── Kết thúc hợp đồng → hệ thống tính tiền hoàn cọc → lưu lịch sử
   └── Phòng chỉ về "Trống" nếu không còn người nào khác trong phòng
```

---

## 9. QUY TẮC CODE

- TypeScript strict, không dùng `any`
- Server Components mặc định, Client Components khi cần (`'use client'`)
- Validate bằng Zod ở client trước khi gọi Supabase
- Không bao giờ bỏ RLS trên Supabase production
- Không có chức năng xóa người thuê (tránh mất lịch sử hóa đơn)
