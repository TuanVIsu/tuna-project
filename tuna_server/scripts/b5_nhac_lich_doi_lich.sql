-- =====================================================================
-- TUNA - ĐỢT B5: NHẮC LỊCH THI, NHẮC GIỮ CHUỖI HỌC, BÁO ĐỔI LỊCH (dán vào Supabase > SQL Editor rồi Run)
-- SAO LƯU CSDL TRƯỚC. Cần đã chạy scripts/b4_bao_nghi_thong_bao.sql.
--  - Chạy TRƯỚC khi đưa server mới lên. Server cũ vẫn chạy bình thường sau bước này.
--  - Chỉ nới loại tin được phép và THÊM một cột, một chỉ mục; không sửa hay xóa dữ liệu. Chạy lại được.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';

DO $$ BEGIN
  IF to_regclass('public.student_notifications') IS NULL OR to_regclass('public.push_subscriptions') IS NULL THEN
    RAISE EXCEPTION 'Chưa có đợt B4: hãy chạy b4_bao_nghi_thong_bao.sql trước';
  END IF;
END $$;

-- 1. Thêm hai loại tin: moved (đổi ngày, tiết, phòng) và exam (nhắc lịch thi)
ALTER TABLE public.student_notifications DROP CONSTRAINT IF EXISTS student_notifications_type_check;
ALTER TABLE public.student_notifications ADD CONSTRAINT student_notifications_type_check
  CHECK (type IN ('cancelled', 'restored', 'makeup', 'moved', 'exam'));

-- 2. Mỗi sinh viên chỉ được nhắc một lần cho một buổi thi (kể cả khi server khởi động lại giữa chừng)
CREATE UNIQUE INDEX IF NOT EXISTS student_notifications_exam_once ON public.student_notifications (user_id, schedule_id) WHERE type = 'exam';

-- 3. Ngày gần nhất đã nhắc giữ chuỗi trên thiết bị này (mỗi ngày nhắc một lần)
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS streak_reminded_on DATE;

COMMIT;

-- Kiểm tra: phải ra loai_tin = 1, chi_muc = 1, cot_moi = 1
SELECT (SELECT COUNT(*) FROM pg_constraint WHERE conname = 'student_notifications_type_check' AND pg_get_constraintdef(oid) LIKE '%exam%') AS loai_tin,
       (SELECT COUNT(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'student_notifications_exam_once') AS chi_muc,
       (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'push_subscriptions' AND column_name = 'streak_reminded_on') AS cot_moi;
