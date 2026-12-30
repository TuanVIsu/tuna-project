-- =====================================================================
-- TUNA - ĐỢT A2, BƯỚC 1: POSTGRESQL TỰ CHẶN DỮ LIỆU THEO TRƯỜNG (dán vào Supabase > SQL Editor rồi Run)
-- SAO LƯU CSDL TRƯỚC. Cần đã chạy scripts/a1_nhieu_truong.sql.
--  - Chạy TRƯỚC khi đưa server mới lên. Server cũ vẫn chạy bình thường sau bước này.
--  - Không sửa hay xóa dữ liệu. Chạy trọn gói: lỗi ở đâu thì không có gì thay đổi. Chạy lại được.
--  - Gỡ ra: scripts/a2_go_bo.sql (rồi dùng lại server cũ).
-- Server vẫn kết nối bằng tài khoản như cũ; mỗi truy vấn tự hạ xuống vai trò tuna_app (không đăng nhập được, không cần mật khẩu)
-- và chỉ thấy dữ liệu của trường ghi trong app.school_id.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';

DO $$ BEGIN
  IF to_regclass('public.schools') IS NULL THEN RAISE EXCEPTION 'Chưa có đợt A1: hãy chạy a1_nhieu_truong.sql trước'; END IF;
END $$;

-- 1. Vai trò quyền thấp cho server
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tuna_app') THEN
    CREATE ROLE tuna_app NOLOGIN;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tuna_app' AND (rolsuper OR rolbypassrls OR rolcanlogin)) THEN
    RAISE EXCEPTION 'Vai trò tuna_app đang có quyền quá cao, dừng lại';
  END IF;
  EXECUTE format('GRANT tuna_app TO %I', current_user);
END $$;
GRANT USAGE ON SCHEMA public TO tuna_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.faculty_majors, public.academic_cohorts, public.curriculum_plans, public.admin_library_resources, public.questions, public.exam_tests, public.chunk_texts, public.system_ai_settings, public.users, public.admin_audit_logs, public.schedules, public.doc_index, public.community_messages, public.ai_tasks, public.student_course_grades, public.learning_timelines, public.streak_logs, public.ai_token_logs, public.user_documents, public.user_avatars, public.quiz_answer_attempts, public.exam_test_items, public.doc_chunks
  TO tuna_app;
GRANT SELECT ON public.schools, public.campuses TO tuna_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tuna_app;

-- 2. Trường của truy vấn đang chạy
CREATE OR REPLACE FUNCTION public.app_school_id() RETURNS INTEGER
  LANGUAGE sql STABLE SET search_path = ''
  AS $$ SELECT NULLIF(current_setting('app.school_id', true), '')::integer $$;

-- Mã trường mặc định khi thêm dòng: trường của truy vấn; chạy tay trong SQL Editor thì lấy trường duy nhất.
-- Có từ 2 trường trở lên mà không nói rõ trường nào -> NULL -> bị từ chối, không âm thầm ghi vào CTUT.
CREATE OR REPLACE FUNCTION public.app_default_school() RETURNS INTEGER
  LANGUAGE sql STABLE SET search_path = ''
  AS $$ SELECT COALESCE(public.app_school_id(),
    (SELECT MIN(id) FROM public.schools HAVING COUNT(*) = 1)) $$;

ALTER TABLE public.users ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.faculty_majors ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.academic_cohorts ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.curriculum_plans ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.schedules ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.admin_library_resources ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.questions ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.exam_tests ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.doc_index ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.chunk_texts ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.community_messages ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.admin_audit_logs ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.system_ai_settings ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.ai_tasks ALTER COLUMN school_id SET DEFAULT public.app_default_school();

-- 3. Quy tắc chặn
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_email_domains ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schools;
CREATE POLICY tuna_school ON public.schools FOR SELECT TO tuna_app USING (id = (SELECT public.app_school_id()));
DROP POLICY IF EXISTS tuna_school ON public.campuses;
CREATE POLICY tuna_school ON public.campuses FOR SELECT TO tuna_app USING (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.faculty_majors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.faculty_majors;
CREATE POLICY tuna_school ON public.faculty_majors FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.academic_cohorts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.academic_cohorts;
CREATE POLICY tuna_school ON public.academic_cohorts FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.curriculum_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.curriculum_plans;
CREATE POLICY tuna_school ON public.curriculum_plans FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.admin_library_resources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.admin_library_resources;
CREATE POLICY tuna_school ON public.admin_library_resources FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.questions;
CREATE POLICY tuna_school ON public.questions FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.exam_tests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.exam_tests;
CREATE POLICY tuna_school ON public.exam_tests FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.chunk_texts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.chunk_texts;
CREATE POLICY tuna_school ON public.chunk_texts FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.system_ai_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.system_ai_settings;
CREATE POLICY tuna_school ON public.system_ai_settings FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.users;
CREATE POLICY tuna_school ON public.users FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.admin_audit_logs;
CREATE POLICY tuna_school ON public.admin_audit_logs FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schedules;
CREATE POLICY tuna_school ON public.schedules FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND (schedules.user_id IS NULL OR EXISTS (SELECT 1 FROM public.users p WHERE p.id = schedules.user_id))
    AND (schedules.curriculum_plan_id IS NULL OR EXISTS (SELECT 1 FROM public.curriculum_plans p WHERE p.id = schedules.curriculum_plan_id)));

ALTER TABLE public.doc_index ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.doc_index;
CREATE POLICY tuna_school ON public.doc_index FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND (doc_index.owner_user_id IS NULL OR EXISTS (SELECT 1 FROM public.users p WHERE p.id = doc_index.owner_user_id)));

ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.community_messages;
CREATE POLICY tuna_school ON public.community_messages FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND EXISTS (SELECT 1 FROM public.users p WHERE p.id = community_messages.user_id));

ALTER TABLE public.ai_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.ai_tasks;
CREATE POLICY tuna_school ON public.ai_tasks FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND (ai_tasks.user_id IS NULL OR EXISTS (SELECT 1 FROM public.users p WHERE p.id = ai_tasks.user_id)));

ALTER TABLE public.student_course_grades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_course_grades;
CREATE POLICY tuna_school ON public.student_course_grades FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_course_grades.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_course_grades.user_id));

ALTER TABLE public.learning_timelines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.learning_timelines;
CREATE POLICY tuna_school ON public.learning_timelines FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = learning_timelines.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = learning_timelines.user_id));

ALTER TABLE public.streak_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.streak_logs;
CREATE POLICY tuna_school ON public.streak_logs FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = streak_logs.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = streak_logs.user_id));

ALTER TABLE public.ai_token_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.ai_token_logs;
CREATE POLICY tuna_school ON public.ai_token_logs FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = ai_token_logs.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = ai_token_logs.user_id));

ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.user_documents;
CREATE POLICY tuna_school ON public.user_documents FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_documents.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_documents.user_id));

ALTER TABLE public.user_avatars ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.user_avatars;
CREATE POLICY tuna_school ON public.user_avatars FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_avatars.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_avatars.user_id));

ALTER TABLE public.quiz_answer_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.quiz_answer_attempts;
CREATE POLICY tuna_school ON public.quiz_answer_attempts FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = quiz_answer_attempts.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = quiz_answer_attempts.user_id)
    AND (quiz_answer_attempts.question_id IS NULL OR EXISTS (SELECT 1 FROM public.questions p WHERE p.id = quiz_answer_attempts.question_id)));

ALTER TABLE public.exam_test_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.exam_test_items;
CREATE POLICY tuna_school ON public.exam_test_items FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.exam_tests p WHERE p.id = exam_test_items.exam_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.exam_tests p WHERE p.id = exam_test_items.exam_id)
    AND EXISTS (SELECT 1 FROM public.questions p WHERE p.id = exam_test_items.question_id));

ALTER TABLE public.doc_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.doc_chunks;
CREATE POLICY tuna_school ON public.doc_chunks FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.doc_index p WHERE p.doc_key = doc_chunks.doc_key))
  WITH CHECK (EXISTS (SELECT 1 FROM public.doc_index p WHERE p.doc_key = doc_chunks.doc_key));

COMMIT;

-- Kiểm tra: phải ra bang_duoc_chan = 26, bang_bo_sot = 0, server_dung_duoc = true
SELECT (SELECT COUNT(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND relrowsecurity
          AND relname IN ('faculty_majors', 'academic_cohorts', 'curriculum_plans', 'admin_library_resources', 'questions', 'exam_tests', 'chunk_texts', 'system_ai_settings', 'users', 'admin_audit_logs', 'schedules', 'doc_index', 'community_messages', 'ai_tasks', 'student_course_grades', 'learning_timelines', 'streak_logs', 'ai_token_logs', 'user_documents', 'user_avatars', 'quiz_answer_attempts', 'exam_test_items', 'doc_chunks', 'schools', 'campuses', 'school_email_domains')) AS bang_duoc_chan,
       (SELECT COUNT(*) FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
          AND NOT c.relrowsecurity AND has_table_privilege('tuna_app', c.oid, 'SELECT')) AS bang_bo_sot,
       pg_has_role(current_user, 'tuna_app', 'MEMBER') AS server_dung_duoc;
