-- =====================================================================
-- TUNA - B3: RÀ SOÁT DỮ LIỆU CŨ. CHỈ ĐỌC, KHÔNG SỬA GÌ (dán vào Supabase > SQL Editor rồi Run)
-- Cần đã chạy b1_lop_ghep_mon_hoc.sql. Mỗi dòng là một mục nên mở ra xem lại:
--  1. DE_DOC_NHAM_COT : đề nạp từ Excel trước bản sửa EX3, phương án trùng nguyên văn câu hỏi (đọc nhầm cột).
--                       Đáp án của các câu này cũng có thể sai. Cách sửa: xóa đề rồi nạp lại file Excel gốc.
--  2. HOC_LIEU_THIEU_NGANH, DE_THIEU_NGANH : môn có trong khung của nhiều ngành nhưng mới gắn một phần.
--                       Cách sửa: bấm Sửa học liệu, đánh dấu thêm ngành ở ô "Áp dụng cho".
-- =====================================================================
WITH mon AS ( -- mỗi môn (theo tên) đang được học ở những ngành nào
  SELECT school_id, LOWER(TRIM(subject_name)) AS ten, ARRAY_AGG(DISTINCT TRIM(major_name)) AS nganh
  FROM public.curriculum_plans GROUP BY 1, 2
), cau AS (
  SELECT i.exam_id, q.answer, EXISTS (
    SELECT 1 FROM jsonb_path_query(q.options, '$.** ? (@.type() == "string")') v
    WHERE LOWER(TRIM(REGEXP_REPLACE(v #>> '{}', '^[A-D][.)]\s*', ''))) = LOWER(TRIM(q.question))
  ) AS nham
  FROM public.exam_test_items i JOIN public.questions q ON q.id = i.question_id
)
SELECT 1 AS nhom, 'DE_DOC_NHAM_COT' AS loai, e.school_id AS truong, e.id, e.title AS tieu_de, e.subject_name AS mon,
       COUNT(*) FILTER (WHERE c.nham) || '/' || COUNT(*) || ' câu có phương án trùng câu hỏi; '
         || COUNT(*) FILTER (WHERE UPPER(LEFT(TRIM(c.answer), 1)) = 'A') || ' câu có đáp án A' AS chi_tiet
FROM public.exam_tests e JOIN cau c ON c.exam_id = e.id
GROUP BY e.id HAVING COUNT(*) FILTER (WHERE c.nham) > 0
UNION ALL
SELECT 2, 'HOC_LIEU_THIEU_NGANH', r.school_id, r.id, r.title, r.subject_name,
       'Đang gắn: ' || ARRAY_TO_STRING(r.faculty_majors, ', ') || '. Môn còn có ở: ' || ARRAY_TO_STRING(t.thieu, ', ')
FROM public.admin_library_resources r
JOIN mon m ON m.school_id = r.school_id AND m.ten = LOWER(TRIM(r.subject_name))
CROSS JOIN LATERAL (SELECT ARRAY(SELECT n FROM UNNEST(m.nganh) n
  WHERE NOT EXISTS (SELECT 1 FROM UNNEST(r.faculty_majors) f WHERE LOWER(TRIM(f)) = LOWER(n))) AS thieu) t
WHERE CARDINALITY(t.thieu) > 0 AND NOT (r.faculty_majors && ARRAY['ALL', 'Tất cả ngành', 'Tất cả'])
UNION ALL
SELECT 3, 'DE_THIEU_NGANH', e.school_id, e.id, e.title, e.subject_name,
       'Đang gắn: ' || ARRAY_TO_STRING(g.co, ', ') || '. Môn còn có ở: ' || ARRAY_TO_STRING(t.thieu, ', ')
FROM public.exam_tests e
JOIN mon m ON m.school_id = e.school_id AND m.ten = LOWER(TRIM(e.subject_name))
CROSS JOIN LATERAL (SELECT CASE WHEN CARDINALITY(e.faculty_majors) > 0 THEN e.faculty_majors ELSE ARRAY[COALESCE(e.faculty_major, '')]::text[] END AS co) g
CROSS JOIN LATERAL (SELECT ARRAY(SELECT n FROM UNNEST(m.nganh) n
  WHERE NOT EXISTS (SELECT 1 FROM UNNEST(g.co) f WHERE LOWER(TRIM(f)) = LOWER(n))) AS thieu) t
WHERE CARDINALITY(t.thieu) > 0 AND NOT (g.co && ARRAY['ALL', 'Tất cả ngành', 'Tất cả'])
ORDER BY 1, 3, 4;
