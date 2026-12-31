-- =====================================================================
-- TUNA - B2: NỐI LẠI CÁC BUỔI HỌC CŨ ĐÃ MẤT LIÊN KẾT VỚI KHUNG CHƯƠNG TRÌNH (dán vào Supabase > SQL Editor rồi Run)
-- SAO LƯU CSDL TRƯỚC. Không bắt buộc; chạy một lần sau b1_lop_ghep_mon_hoc.sql.
--  - Vì sao cần: trước đây nạp lại Khung CTĐT làm mọi buổi học của lớp mất liên kết và biến khỏi trang Thời khóa biểu.
--  - CHỈ điền schedules.curriculum_plan_id đang TRỐNG, không sửa ngày giờ, phòng, giảng viên; không xóa gì. Chạy lại được.
--  - Nối khi cùng trường + cùng lớp + cùng mã môn (buổi không ghi mã thì so đúng tên môn). Môn có ở nhiều kỳ của lớp thì KHÔNG đoán.
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '10s';

UPDATE public.schedules s SET curriculum_plan_id = p.id
FROM (SELECT school_id, UPPER(TRIM(class_name)) AS lop, UPPER(TRIM(subject_code)) AS ma, MIN(id) AS id
      FROM public.curriculum_plans WHERE COALESCE(TRIM(class_name), '') <> '' GROUP BY 1, 2, 3 HAVING COUNT(*) = 1) p
WHERE s.schedule_scope = 'academic' AND s.curriculum_plan_id IS NULL
  AND s.school_id = p.school_id AND UPPER(TRIM(s.class_name)) = p.lop AND UPPER(TRIM(s.subject_code)) = p.ma;

UPDATE public.schedules s SET curriculum_plan_id = p.id
FROM (SELECT school_id, UPPER(TRIM(class_name)) AS lop, LOWER(TRIM(subject_name)) AS ten, MIN(id) AS id
      FROM public.curriculum_plans WHERE COALESCE(TRIM(class_name), '') <> '' GROUP BY 1, 2, 3 HAVING COUNT(*) = 1) p
WHERE s.schedule_scope = 'academic' AND s.curriculum_plan_id IS NULL AND COALESCE(TRIM(s.subject_code), '') = ''
  AND s.school_id = p.school_id AND UPPER(TRIM(s.class_name)) = p.lop AND LOWER(TRIM(s.title)) = p.ten;

COMMIT;

-- Còn lại: các buổi chưa nối được (môn không có trong khung của lớp, hoặc có ở nhiều kỳ). Bảng trống là tốt nhất.
SELECT school_id AS truong, class_name AS lop, subject_code AS ma_mon, title AS ten_buoi, COUNT(*) AS so_buoi,
       MIN(specific_date) AS tu_ngay, MAX(specific_date) AS den_ngay
FROM public.schedules
WHERE schedule_scope = 'academic' AND curriculum_plan_id IS NULL AND COALESCE(TRIM(class_name), '') <> ''
GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 4;
