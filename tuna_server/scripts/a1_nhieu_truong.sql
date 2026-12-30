-- =====================================================================
-- TUNA - ĐỢT A1: NỀN TẢNG NHIỀU TRƯỜNG (dán vào Supabase > SQL Editor rồi Run)
-- SAO LƯU CSDL TRƯỚC KHI CHẠY. Nên chạy lúc ít người dùng.
--  - Chỉ THÊM 3 bảng, cột school_id/campus_id và ràng buộc; không sửa hay xóa dữ liệu cũ.
--  - Dữ liệu hiện có thuộc trường số 1 (CTUT).
--  - Chạy trọn gói: lỗi ở đâu thì không có gì thay đổi. Chạy lại lần nữa cũng không sao.
--  - CHƯA thêm trường thứ hai cho tới khi xong đợt A2 và A3.
-- Cho cùng kết quả với: npm run migrate:schools -- --apply --da-sao-luu
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';

-- 1. Bảng mới
CREATE TABLE IF NOT EXISTS public.schools (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  short_name VARCHAR(50),
  logo_url TEXT,
  primary_color VARCHAR(20),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS public.campuses (
  id SERIAL PRIMARY KEY,
  school_id INTEGER NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT campuses_school_code_key UNIQUE (school_id, code),
  CONSTRAINT campuses_id_school_key UNIQUE (id, school_id)
);
CREATE TABLE IF NOT EXISTS public.school_email_domains (
  id SERIAL PRIMARY KEY,
  school_id INTEGER NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  domain VARCHAR(255) NOT NULL UNIQUE CHECK (domain = LOWER(domain)),
  include_subdomains BOOLEAN NOT NULL DEFAULT FALSE
);

-- 2. Trường số 1
INSERT INTO public.schools (id, code, name, short_name)
VALUES (1, 'CTUT', 'Trường Đại học Kỹ thuật - Công nghệ Cần Thơ', 'CTUT') ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = 1 AND code = 'CTUT') THEN
    RAISE EXCEPTION 'Trường số 1 không phải CTUT, dừng để không gán nhầm dữ liệu';
  END IF;
END $$;
SELECT setval(pg_get_serial_sequence('public.schools', 'id'), (SELECT MAX(id) FROM public.schools));
INSERT INTO public.school_email_domains (school_id, domain, include_subdomains)
VALUES (1, 'ctuet.edu.vn', TRUE) ON CONFLICT (domain) DO NOTHING;

-- 3. Mã trường cho 14 bảng
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT users_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.faculty_majors ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT faculty_majors_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.academic_cohorts ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT academic_cohorts_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.curriculum_plans ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT curriculum_plans_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT schedules_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.admin_library_resources ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT admin_library_resources_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT questions_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.exam_tests ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT exam_tests_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.doc_index ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT doc_index_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.chunk_texts ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT chunk_texts_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.community_messages ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT community_messages_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT admin_audit_logs_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.system_ai_settings ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT system_ai_settings_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.ai_tasks ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT ai_tasks_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;

-- 4. Cơ sở (để trống được; phải thuộc đúng trường)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS campus_id INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_campus_school_fkey' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_campus_school_fkey
      FOREIGN KEY (campus_id, school_id) REFERENCES public.campuses (id, school_id) ON DELETE RESTRICT;
  END IF;
END $$;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS campus_id INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_campus_school_fkey' AND conrelid = 'public.schedules'::regclass) THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_campus_school_fkey
      FOREIGN KEY (campus_id, school_id) REFERENCES public.campuses (id, school_id) ON DELETE RESTRICT;
  END IF;
END $$;

-- 5. Không trùng trong cùng một trường
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_school_student_code_key' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_school_student_code_key
      UNIQUE (school_id, student_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'faculty_majors_school_code_key' AND conrelid = 'public.faculty_majors'::regclass) THEN
    ALTER TABLE public.faculty_majors ADD CONSTRAINT faculty_majors_school_code_key
      UNIQUE (school_id, major_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'faculty_majors_school_name_key' AND conrelid = 'public.faculty_majors'::regclass) THEN
    ALTER TABLE public.faculty_majors ADD CONSTRAINT faculty_majors_school_name_key
      UNIQUE (school_id, major_name);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'academic_cohorts_school_code_key' AND conrelid = 'public.academic_cohorts'::regclass) THEN
    ALTER TABLE public.academic_cohorts ADD CONSTRAINT academic_cohorts_school_code_key
      UNIQUE (school_id, cohort_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'curriculum_plans_school_record_key' AND conrelid = 'public.curriculum_plans'::regclass) THEN
    ALTER TABLE public.curriculum_plans ADD CONSTRAINT curriculum_plans_school_record_key
      UNIQUE (school_id, class_name, cohort, semester_index, subject_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'questions_school_content_key' AND conrelid = 'public.questions'::regclass) THEN
    ALTER TABLE public.questions ADD CONSTRAINT questions_school_content_key
      UNIQUE (school_id, subject, question);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chunk_texts_school_hash_key' AND conrelid = 'public.chunk_texts'::regclass) THEN
    ALTER TABLE public.chunk_texts ADD CONSTRAINT chunk_texts_school_hash_key
      UNIQUE (school_id, chunk_hash);
  END IF;
END $$;

COMMIT;

-- Kiểm tra: phải ra so_truong = 1, bang_co_ma_truong = 14, rang_buoc_moi = 7
SELECT (SELECT COUNT(*) FROM public.schools) AS so_truong,
       (SELECT COUNT(*) FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
         WHERE c.table_schema = 'public' AND c.column_name = 'school_id' AND t.table_type = 'BASE TABLE'
           AND c.table_name NOT IN ('campuses', 'school_email_domains')) AS bang_co_ma_truong,
       (SELECT COUNT(*) FROM pg_constraint WHERE conname IN ('users_school_student_code_key', 'faculty_majors_school_code_key', 'faculty_majors_school_name_key', 'academic_cohorts_school_code_key', 'curriculum_plans_school_record_key', 'questions_school_content_key', 'chunk_texts_school_hash_key')) AS rang_buoc_moi;
