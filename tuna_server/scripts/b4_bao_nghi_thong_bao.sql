-- =====================================================================
-- TUNA - ĐỢT B4: BÁO NGHỈ BUỔI HỌC, BUỔI HỌC BÙ, THÔNG BÁO CHO SINH VIÊN (dán vào Supabase > SQL Editor rồi Run)
-- SAO LƯU CSDL TRƯỚC. Cần đã chạy scripts/a2_tach_du_lieu.sql và scripts/b1_lop_ghep_mon_hoc.sql.
--  - Chạy TRƯỚC khi đưa server mới lên. Server cũ vẫn chạy bình thường sau bước này.
--  - Chỉ THÊM bảng và cột, không sửa hay xóa dữ liệu. Chạy trọn gói: lỗi ở đâu thì không có gì thay đổi. Chạy lại được.
--  - Nếu sau này chạy lại a2_go_bo.sql + a2_tach_du_lieu.sql thì phải chạy lại b1 rồi file này (để cấp lại quyền).
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';

DO $$ BEGIN
  IF to_regrole('tuna_app') IS NULL OR to_regprocedure('public.app_school_id()') IS NULL THEN
    RAISE EXCEPTION 'Chưa có đợt A2: hãy chạy a2_tach_du_lieu.sql trước';
  END IF;
  IF to_regclass('public.schedule_classes') IS NULL OR to_regclass('public.student_courses') IS NULL THEN
    RAISE EXCEPTION 'Chưa có đợt B1: hãy chạy b1_lop_ghep_mon_hoc.sql trước';
  END IF;
END $$;

-- 1. Buổi học được báo nghỉ (cancelled_at có giá trị = nghỉ) và buổi học bù (makeup_of trỏ về buổi đã nghỉ)
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(300);
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS cancelled_by INTEGER;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS makeup_of INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_cancelled_by_fkey' AND conrelid = 'public.schedules'::regclass) THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_makeup_of_fkey' AND conrelid = 'public.schedules'::regclass) THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_makeup_of_fkey FOREIGN KEY (makeup_of) REFERENCES public.schedules(id) ON DELETE SET NULL;
  END IF;
END $$;
-- Mỗi buổi nghỉ chỉ có một buổi bù
CREATE UNIQUE INDEX IF NOT EXISTS schedules_makeup_once ON public.schedules (makeup_of) WHERE makeup_of IS NOT NULL;

-- 2. Tin gửi cho từng sinh viên (hiện ở chuông thông báo)
CREATE TABLE IF NOT EXISTS public.student_notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  schedule_id INTEGER REFERENCES public.schedules(id) ON DELETE SET NULL,
  type VARCHAR(20) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(600) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT student_notifications_type_check CHECK (type IN ('cancelled', 'restored', 'makeup'))
);
CREATE INDEX IF NOT EXISTS idx_student_notifications_user ON public.student_notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_notifications_schedule ON public.student_notifications (schedule_id);

-- 3. Thiết bị (trình duyệt) mà sinh viên cho phép nhận thông báo đẩy
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh VARCHAR(200) NOT NULL,
  auth VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint)
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON public.push_subscriptions (user_id);

-- 4. Chặn theo trường + cấp quyền cho server
ALTER TABLE public.student_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_notifications;
CREATE POLICY tuna_school ON public.student_notifications FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_notifications.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_notifications.user_id));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.push_subscriptions;
CREATE POLICY tuna_school ON public.push_subscriptions FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = push_subscriptions.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = push_subscriptions.user_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_notifications, public.push_subscriptions TO tuna_app;
GRANT USAGE, SELECT ON SEQUENCE public.student_notifications_id_seq, public.push_subscriptions_id_seq TO tuna_app;

COMMIT;

-- Kiểm tra: phải ra bang_moi = 2, cot_moi = 4, bang_bo_sot = 0
SELECT (SELECT COUNT(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relrowsecurity AND relname IN ('student_notifications', 'push_subscriptions')) AS bang_moi,
       (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'schedules'
          AND column_name IN ('cancelled_at', 'cancel_reason', 'cancelled_by', 'makeup_of')) AS cot_moi,
       (SELECT COUNT(*) FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
          AND NOT c.relrowsecurity AND has_table_privilege('tuna_app', c.oid, 'SELECT')) AS bang_bo_sot;
