-- =====================================================================
-- TUNA - ĐỢT A2, BƯỚC 2: CHO PHÉP HAI TRƯỜNG TRÙNG MSSV, MÃ NGÀNH, KHÓA...
-- CHỈ chạy ngay TRƯỚC khi thêm trường thứ hai, và SAU khi server mới (A2) đã chạy ổn.
-- Server cũ sẽ lỗi khi nạp khung chương trình, thêm khóa, sinh câu hỏi nếu chạy bước này.
-- SAO LƯU CSDL TRƯỚC. Chỉ có một trường thì KHÔNG cần chạy.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';
DO $$ BEGIN
  IF to_regprocedure('public.app_school_id()') IS NULL THEN RAISE EXCEPTION 'Chưa chạy a2_tach_du_lieu.sql'; END IF;
END $$;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_student_code_key;
ALTER TABLE public.faculty_majors DROP CONSTRAINT IF EXISTS faculty_majors_major_code_key;
ALTER TABLE public.faculty_majors DROP CONSTRAINT IF EXISTS faculty_majors_major_name_key;
ALTER TABLE public.academic_cohorts DROP CONSTRAINT IF EXISTS academic_cohorts_cohort_code_key;
ALTER TABLE public.curriculum_plans DROP CONSTRAINT IF EXISTS unique_curriculum_record;
ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS unique_subject_question_content;
DO $$ BEGIN
  IF (SELECT array_length(conkey, 1) FROM pg_constraint WHERE conrelid = 'public.chunk_texts'::regclass AND contype = 'p') = 1 THEN
    ALTER TABLE public.chunk_texts DROP CONSTRAINT chunk_texts_pkey;
    ALTER TABLE public.chunk_texts ADD CONSTRAINT chunk_texts_pkey PRIMARY KEY (school_id, chunk_hash);
  END IF;
END $$;
COMMIT;

-- Kiểm tra: con_sot phải = 0 (ràng buộc không trùng toàn hệ thống còn sót trên các mã của trường)
SELECT COUNT(*) AS con_sot
FROM pg_index i
WHERE i.indisunique
  AND i.indrelid IN ('public.users'::regclass, 'public.faculty_majors'::regclass, 'public.academic_cohorts'::regclass, 'public.curriculum_plans'::regclass, 'public.questions'::regclass, 'public.chunk_texts'::regclass)
  -- [PF1] xét tên cột của chỉ mục (dò chữ trong câu định nghĩa khớp nhầm "public.questions" của khóa chính)
  AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
              AND a.attname IN ('student_code', 'major_code', 'major_name', 'cohort_code', 'subject_code', 'question', 'chunk_hash'))
  AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey) AND a.attname = 'school_id');
