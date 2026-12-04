-- =====================================================================
-- CHỈ DÙNG CHO SUPABASE/CSDL TEST: LÀM TRỐNG DỮ LIỆU 23 BẢNG CỦA TUNA (GIỮ NGUYÊN CẤU TRÚC BẢNG)
-- Dùng khi bảng đã có sẵn (đã có dữ liệu) và chạy 02_du_lieu_mau.sql báo lỗi
-- "duplicate key value violates unique constraint ..._pkey".
-- Thứ tự: chạy file này -> chạy 02_du_lieu_mau.sql (KHÔNG cần chạy lại 01).
-- RESTART IDENTITY: các cột id tự tăng đếm lại từ 1. Bảng library_texts (nếu có) không bị đụng tới.
-- TUYỆT ĐỐI KHÔNG chạy trên CSDL thật: mọi tài khoản, điểm, lịch học... sẽ mất hết.
-- =====================================================================
TRUNCATE TABLE public.academic_cohorts, public.admin_audit_logs, public.admin_library_resources, public.ai_tasks, public.ai_token_logs, public.chunk_texts, public.community_messages, public.curriculum_plans, public.doc_chunks, public.doc_index, public.exam_test_items, public.exam_tests, public.faculty_majors, public.learning_timelines, public.questions, public.quiz_answer_attempts, public.schedules, public.streak_logs, public.student_course_grades, public.system_ai_settings, public.user_avatars, public.user_documents, public.users RESTART IDENTITY CASCADE;
