-- Người đại diện trả tiền của phòng (1 phòng nhiều người, chỉ 1 người trả tiền)
-- Chạy 1 lần trong Supabase SQL Editor
alter table rooms add column if not exists payer_tenant_id uuid references tenants(id) on delete set null;
