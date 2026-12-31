-- =====================================================================
-- CHỈ DÙNG CHO SUPABASE/CSDL TEST: XÓA TOÀN BỘ 30 BẢNG CỦA TUNA (MẤT HẾT DỮ LIỆU)
-- Chạy khi project test đã có bảng cũ và bạn muốn nạp lại từ đầu bằng 01 + 02.
-- TUYỆT ĐỐI KHÔNG chạy trên CSDL thật.
-- =====================================================================
DROP TABLE IF EXISTS public.academic_cohorts, public.admin_audit_logs, public.admin_library_resources, public.ai_tasks, public.ai_token_logs, public.chunk_texts, public.community_messages, public.curriculum_plans, public.doc_chunks, public.doc_index, public.exam_test_items, public.exam_tests, public.faculty_majors, public.learning_timelines, public.questions, public.quiz_answer_attempts, public.schedules, public.schedule_classes, public.student_courses, public.student_notifications, public.push_subscriptions, public.streak_logs, public.student_course_grades, public.system_ai_settings, public.user_avatars, public.user_documents, public.users, public.campuses, public.school_email_domains, public.schools CASCADE;
