-- =====================================================================
-- TUNA - GỠ ĐỢT A2 (cả bước 1 và bước 2). Sau khi chạy phải dùng lại server cũ: server mới sẽ không khởi động.
-- Chỉ gỡ được khi chưa có trường thứ hai. Không xóa dữ liệu.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';
DO $$ BEGIN
  IF (SELECT COUNT(*) FROM public.schools) > 1 THEN RAISE EXCEPTION 'Đang có nhiều trường, không gỡ được'; END IF;
END $$;
DROP POLICY IF EXISTS tuna_school ON public.faculty_majors;
ALTER TABLE public.faculty_majors DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.academic_cohorts;
ALTER TABLE public.academic_cohorts DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.curriculum_plans;
ALTER TABLE public.curriculum_plans DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.admin_library_resources;
ALTER TABLE public.admin_library_resources DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.questions;
ALTER TABLE public.questions DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.exam_tests;
ALTER TABLE public.exam_tests DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.chunk_texts;
ALTER TABLE public.chunk_texts DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.system_ai_settings;
ALTER TABLE public.system_ai_settings DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.users;
ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.admin_audit_logs;
ALTER TABLE public.admin_audit_logs DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schedules;
ALTER TABLE public.schedules DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.doc_index;
ALTER TABLE public.doc_index DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.community_messages;
ALTER TABLE public.community_messages DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.ai_tasks;
ALTER TABLE public.ai_tasks DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_course_grades;
ALTER TABLE public.student_course_grades DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.learning_timelines;
ALTER TABLE public.learning_timelines DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.streak_logs;
ALTER TABLE public.streak_logs DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.ai_token_logs;
ALTER TABLE public.ai_token_logs DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.user_documents;
ALTER TABLE public.user_documents DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.user_avatars;
ALTER TABLE public.user_avatars DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.quiz_answer_attempts;
ALTER TABLE public.quiz_answer_attempts DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.exam_test_items;
ALTER TABLE public.exam_test_items DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.doc_chunks;
ALTER TABLE public.doc_chunks DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.campuses;
ALTER TABLE public.campuses DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schools;
ALTER TABLE public.schools DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.faculty_majors ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.academic_cohorts ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.curriculum_plans ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.schedules ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.admin_library_resources ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.questions ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.exam_tests ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.doc_index ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.chunk_texts ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.community_messages ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.admin_audit_logs ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.system_ai_settings ALTER COLUMN school_id SET DEFAULT 1;
ALTER TABLE public.ai_tasks ALTER COLUMN school_id SET DEFAULT 1;
DROP FUNCTION IF EXISTS public.app_default_school();
DROP FUNCTION IF EXISTS public.app_school_id();
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_student_code_key') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_student_code_key UNIQUE (student_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'faculty_majors_major_code_key') THEN
    ALTER TABLE public.faculty_majors ADD CONSTRAINT faculty_majors_major_code_key UNIQUE (major_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'faculty_majors_major_name_key') THEN
    ALTER TABLE public.faculty_majors ADD CONSTRAINT faculty_majors_major_name_key UNIQUE (major_name);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'academic_cohorts_cohort_code_key') THEN
    ALTER TABLE public.academic_cohorts ADD CONSTRAINT academic_cohorts_cohort_code_key UNIQUE (cohort_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_curriculum_record') THEN
    ALTER TABLE public.curriculum_plans ADD CONSTRAINT unique_curriculum_record UNIQUE (class_name, cohort, semester_index, subject_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'unique_subject_question_content') THEN
    ALTER TABLE public.questions ADD CONSTRAINT unique_subject_question_content UNIQUE (subject, question);
  END IF;
END $$;
DO $$ BEGIN
  IF (SELECT array_length(conkey, 1) FROM pg_constraint WHERE conrelid = 'public.chunk_texts'::regclass AND contype = 'p') = 2 THEN
    ALTER TABLE public.chunk_texts DROP CONSTRAINT chunk_texts_pkey;
    ALTER TABLE public.chunk_texts ADD CONSTRAINT chunk_texts_pkey PRIMARY KEY (chunk_hash);
  END IF;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM tuna_app;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM tuna_app;
REVOKE USAGE ON SCHEMA public FROM tuna_app;
COMMIT;
