-- Cho phép ngày sinh chỉ có năm (hoặc tháng/năm): đổi cột date → text
-- Giá trị lưu: 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD' (dữ liệu cũ giữ nguyên dạng YYYY-MM-DD)
-- Chạy 1 lần trong Supabase SQL Editor
alter table tenants alter column date_of_birth type text using date_of_birth::text;
