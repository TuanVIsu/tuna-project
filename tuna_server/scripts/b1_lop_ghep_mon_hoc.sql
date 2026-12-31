-- =====================================================================
-- TUNA - ĐỢT B1: BUỔI HỌC NHIỀU LỚP, MÔN HỌC GHÉP, HỌC LIỆU DÙNG CHO NHIỀU NGÀNH (dán vào Supabase > SQL Editor rồi Run)
-- SAO LƯU CSDL TRƯỚC. Cần đã chạy scripts/a2_tach_du_lieu.sql.
--  - Chạy TRƯỚC khi đưa server mới lên. Server cũ vẫn chạy bình thường sau bước này.
--  - Chỉ THÊM bảng và cột, không sửa hay xóa dữ liệu. Chạy trọn gói: lỗi ở đâu thì không có gì thay đổi. Chạy lại được.
--  - Nếu sau này chạy lại a2_go_bo.sql + a2_tach_du_lieu.sql thì phải chạy lại file này (để cấp lại quyền).
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';

DO $$ BEGIN
  IF to_regrole('tuna_app') IS NULL OR to_regprocedure('public.app_school_id()') IS NULL THEN
    RAISE EXCEPTION 'Chưa có đợt A2: hãy chạy a2_tach_du_lieu.sql trước';
  END IF;
END $$;

-- 1. Các lớp học CÙNG một buổi với lớp chính (schedules.class_name). Mỗi lớp giữ môn theo khung CTĐT của mình.
CREATE TABLE IF NOT EXISTS public.schedule_classes (
  id SERIAL PRIMARY KEY,
  schedule_id INTEGER NOT NULL REFERENCES public.schedules(id) ON DELETE CASCADE,
  class_name VARCHAR(50) NOT NULL,
  faculty_major VARCHAR(100),
  cohort VARCHAR(20),
  curriculum_plan_id INTEGER REFERENCES public.curriculum_plans(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT schedule_classes_once UNIQUE (schedule_id, class_name)
);
CREATE INDEX IF NOT EXISTS idx_schedule_classes_class ON public.schedule_classes (UPPER(TRIM(class_name)));
CREATE INDEX IF NOT EXISTS idx_schedule_classes_plan ON public.schedule_classes (curriculum_plan_id);

-- 2. Môn học ghép của từng sinh viên (học vượt, học lại, cải thiện).
--    class_name = lớp học cùng; để trống = môn đã học/được miễn, chỉ ẩn khỏi lịch lớp gốc.
CREATE TABLE IF NOT EXISTS public.student_courses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject_code VARCHAR(30),
  subject_name VARCHAR(255) NOT NULL,
  class_name VARCHAR(50),
  reason VARCHAR(20) NOT NULL DEFAULT 'hoc_vuot',
  status VARCHAR(10) NOT NULL DEFAULT 'pending',
  note VARCHAR(300),
  decided_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT student_courses_once UNIQUE (user_id, subject_name),
  CONSTRAINT student_courses_reason_check CHECK (reason IN ('hoc_vuot', 'hoc_lai', 'cai_thien', 'da_hoc')),
  CONSTRAINT student_courses_status_check CHECK (status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT student_courses_class_check CHECK ((reason = 'da_hoc') = (class_name IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_student_courses_status ON public.student_courses (status);

-- 3. Học liệu / đề thi dùng cho nhiều ngành: mã môn tương ứng ở các ngành khác
ALTER TABLE public.admin_library_resources ADD COLUMN IF NOT EXISTS related_codes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.exam_tests ADD COLUMN IF NOT EXISTS related_codes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.exam_tests ADD COLUMN IF NOT EXISTS faculty_majors TEXT[] NOT NULL DEFAULT '{}'; -- trống = chỉ ngành ở cột faculty_major

-- 4. Chặn theo trường + cấp quyền cho server
ALTER TABLE public.schedule_classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schedule_classes;
CREATE POLICY tuna_school ON public.schedule_classes FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.schedules p WHERE p.id = schedule_classes.schedule_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.schedules p WHERE p.id = schedule_classes.schedule_id)
    AND (schedule_classes.curriculum_plan_id IS NULL OR EXISTS (SELECT 1 FROM public.curriculum_plans p WHERE p.id = schedule_classes.curriculum_plan_id)));

ALTER TABLE public.student_courses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_courses;
CREATE POLICY tuna_school ON public.student_courses FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_courses.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_courses.user_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_classes, public.student_courses TO tuna_app;
GRANT USAGE, SELECT ON SEQUENCE public.schedule_classes_id_seq, public.student_courses_id_seq TO tuna_app;

COMMIT;

-- Kiểm tra: phải ra bang_moi = 2, cot_moi = 3, bang_bo_sot = 0
SELECT (SELECT COUNT(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relrowsecurity AND relname IN ('schedule_classes', 'student_courses')) AS bang_moi,
       (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public'
          AND ((table_name IN ('admin_library_resources', 'exam_tests') AND column_name = 'related_codes') OR (table_name = 'exam_tests' AND column_name = 'faculty_majors'))) AS cot_moi,
       (SELECT COUNT(*) FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
          AND NOT c.relrowsecurity AND has_table_privilege('tuna_app', c.oid, 'SELECT')) AS bang_bo_sot;
