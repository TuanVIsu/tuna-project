-- =====================================================================
-- TUNA - DỮ LIỆU KIỂM THỬ TOÀN DIỆN (23 bảng)
-- Chạy SAU 01_tao_bang.sql, trên CSDL TRỐNG (chỉ dùng cho môi trường test).
-- Mọi ngày tháng tính theo CURRENT_DATE nên dữ liệu luôn "mới".
-- Mật khẩu chung của tài khoản quản trị / giảng viên: TunaTest@2026
--   admin@tuna.test (super_admin) · gv.csdl@tuna.test · gv.web@tuna.test · gv.moi@tuna.test (chờ duyệt)
-- Sinh viên đăng nhập bằng Zalo/Google nên không có mật khẩu (zalo_id: zalo_test_001..012).
-- Toàn bộ tên, email, mã SV là dữ liệu giả.
-- =====================================================================
BEGIN;
SET LOCAL search_path = public;

-- faculty_majors: 3 ngành đang mở (danh sách khóa, ALL, khóa viết kiểu "Khóa 2025") + 1 ngành đã ngừng (4 dòng)
INSERT INTO public.faculty_majors (id, major_code, major_name, total_years, semesters_per_year, total_credits_required, is_active, applied_cohort, created_at) VALUES
  (1, '7480104', 'Hệ Thống Thông Tin', 4, 3, 130, TRUE, 'K23, K24', (CURRENT_DATE - 200 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, '7480201', 'Công Nghệ Thông Tin', 4, 3, 135, TRUE, 'ALL', (CURRENT_DATE - 200 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, '7480103', 'Kỹ Thuật Phần Mềm', 4.5, 2, 140, TRUE, 'K24, Khóa 2025', (CURRENT_DATE - 200 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, '7340101', 'Quản Trị Kinh Doanh', 3.5, 2, 120, FALSE, 'K22', (CURRENT_DATE - 200 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- academic_cohorts: K22 đã đóng, K23-K25 đang học (4 dòng)
INSERT INTO public.academic_cohorts (id, cohort_code, admission_year, is_active, created_at) VALUES
  (1, 'K22', 2022, FALSE, (CURRENT_DATE - 900 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 'K23', 2023, TRUE, (CURRENT_DATE - 600 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 'K24', 2024, TRUE, (CURRENT_DATE - 300 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 'K25', 2025, TRUE, (CURRENT_DATE - 60 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- curriculum_plans: khung CTĐT 3 ngành, có môn tự chọn, môn tiên quyết, 1 khung không ghi lớp (22 dòng)
INSERT INTO public.curriculum_plans (id, major_code, major_name, cohort, class_name, academic_year, semester_index, semester_name, subject_code, subject_name, credits_structure, credits, subject_type, difficulty_base, prerequisite, cumulative_credits, created_at) VALUES
  (1, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2023-2024', 1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 3, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2023-2024', 1, 'Học kỳ 1', 'TT102', 'Toán rời rạc', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 6, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2023-2024', 2, 'Học kỳ 2', 'TT201', 'Cấu trúc dữ liệu và giải thuật', '4(3,1,8)', 4, 'mandatory', 1.5, 'TT101', 10, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2023-2024', 2, 'Học kỳ 2', 'TT202', 'Kỹ năng mềm', '2(1,1,4)', 2, 'elective', 1, NULL, 12, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2023-2024', 3, 'Học kỳ 3', 'HTTT204', 'Cơ sở dữ liệu', '3(2,1,6)', 3, 'mandatory', 1.5, 'TT201', 15, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2023-2024', 3, 'Học kỳ 3', 'CNTT205', 'Mạng máy tính', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 18, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2024-2025', 4, 'Học kỳ 4', 'CNTT301', 'Lập trình Web', '3(2,1,6)', 3, 'mandatory', 1.5, 'HTTT204', 21, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, '7480104', 'Hệ Thống Thông Tin', 'K23', 'DH23HTTT01', '2024-2025', 4, 'Học kỳ 4', 'HTTT305', 'Phân tích thiết kế hệ thống', '3(2,1,6)', 3, 'mandatory', 1.5, 'HTTT204', 24, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, '7480104', 'Hệ Thống Thông Tin', 'K24', 'DH24HTTT01', '2024-2025', 1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 3, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, '7480104', 'Hệ Thống Thông Tin', 'K24', 'DH24HTTT01', '2024-2025', 1, 'Học kỳ 1', 'TT102', 'Toán rời rạc', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 6, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, '7480104', 'Hệ Thống Thông Tin', 'K24', 'DH24HTTT01', '2024-2025', 2, 'Học kỳ 2', 'TT201', 'Cấu trúc dữ liệu và giải thuật', '4(3,1,8)', 4, 'mandatory', 1.5, 'TT101', 10, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, '7480104', 'Hệ Thống Thông Tin', 'K24', 'DH24HTTT01', '2024-2025', 2, 'Học kỳ 2', 'TT202', 'Kỹ năng mềm', '2(1,1,4)', 2, 'elective', 1, NULL, 12, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, '7480201', 'Công Nghệ Thông Tin', 'K24', 'DH24CNTT01', '2024-2025', 1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 3, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, '7480201', 'Công Nghệ Thông Tin', 'K24', 'DH24CNTT01', '2024-2025', 1, 'Học kỳ 1', 'TT103', 'Giải tích', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 6, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, '7480201', 'Công Nghệ Thông Tin', 'K24', 'DH24CNTT01', '2024-2025', 2, 'Học kỳ 2', 'TT201', 'Cấu trúc dữ liệu và giải thuật', '4(3,1,8)', 4, 'mandatory', 1.5, 'TT101', 10, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, '7480201', 'Công Nghệ Thông Tin', 'K24', 'DH24CNTT01', '2024-2025', 2, 'Học kỳ 2', 'CNTT205', 'Mạng máy tính', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 13, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, '7480201', 'Công Nghệ Thông Tin', 'K24', 'DH24CNTT01', '2024-2025', 3, 'Học kỳ 3', 'CNTT301', 'Lập trình Web', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 16, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, '7480201', 'Công Nghệ Thông Tin', 'K24', 'DH24CNTT01', '2024-2025', 3, 'Học kỳ 3', 'CNTT302', 'Trí tuệ nhân tạo', '3(2,1,6)', 3, 'elective', 1, 'TT201', 19, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (19, '7480103', 'Kỹ Thuật Phần Mềm', 'Khóa 2025', NULL, '2025-2026', 1, 'Học kỳ 1', 'TT101', 'Tin học đại cương', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 3, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (20, '7480103', 'Kỹ Thuật Phần Mềm', 'Khóa 2025', NULL, '2025-2026', 1, 'Học kỳ 1', 'KTPM101', 'Nhập môn công nghệ phần mềm', '3(2,1,6)', 3, 'mandatory', 1.5, NULL, 6, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (21, '7480103', 'Kỹ Thuật Phần Mềm', 'Khóa 2025', NULL, '2025-2026', 2, 'Học kỳ 2', 'CNTT301', 'Lập trình Web', '3(2,1,6)', 3, 'mandatory', 1.5, 'TT101', 9, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (22, '7480103', 'Kỹ Thuật Phần Mềm', 'Khóa 2025', NULL, '2025-2026', 2, 'Học kỳ 2', 'KTPM202', 'Kiểm thử phần mềm', '3(2,1,6)', 3, 'elective', 1, 'KTPM101', 12, (CURRENT_DATE - 150 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- users: 1 super_admin, 2 GV đã duyệt + 1 GV chờ duyệt, 13 SV với đủ trạng thái (duyệt/chờ/từ chối/khóa chat/ngừng/chưa có khóa/chưa có lớp/Google+OTP) (17 dòng)
INSERT INTO public.users (id, auth_user_id, zalo_id, google_id, email, password_hash, name, avatar, role, custom_permissions, student_code, class_name, faculty, total_credits, assigned_subject, is_active, is_verified, verification_status, is_locked, lock_until, lock_reason, warning_count, warning_reason, xp_points, current_streak, longest_streak, streak_freeze_count, last_active_date, otp_code, otp_expires_at, created_at, last_warning_reason, avatar_version, cohort) VALUES
  (1, NULL, NULL, NULL, 'admin@tuna.test', '$2b$10$ONe48YxuAj3wHKAXtpIz7.4ULd66emU3CZWQn020aZHU.hWlbCXFW', 'Quản trị hệ thống', NULL, 'super_admin', ARRAY['all']::text[], 'admin', NULL, NULL, 0, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 400 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, NULL),
  (2, NULL, NULL, NULL, 'gv.csdl@tuna.test', '$2b$10$ONe48YxuAj3wHKAXtpIz7.4ULd66emU3CZWQn020aZHU.hWlbCXFW', 'ThS. Trần Minh Khoa', NULL, 'teacher', ARRAY['curriculum', 'schedules', 'users', 'library', 'community']::text[], 'gv_khoa', NULL, NULL, 0, 'Cơ sở dữ liệu', TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, NULL),
  (3, NULL, NULL, NULL, 'gv.web@tuna.test', '$2b$10$ONe48YxuAj3wHKAXtpIz7.4ULd66emU3CZWQn020aZHU.hWlbCXFW', 'TS. Lê Thu Hà', NULL, 'teacher', ARRAY['library', 'community']::text[], 'gv_ha', NULL, NULL, 0, 'Lập trình Web', TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, NULL),
  (4, NULL, NULL, NULL, 'gv.moi@tuna.test', '$2b$10$ONe48YxuAj3wHKAXtpIz7.4ULd66emU3CZWQn020aZHU.hWlbCXFW', 'Nguyễn Văn Mới (GV chờ duyệt)', NULL, 'teacher', ARRAY['library']::text[], 'gv_moi', NULL, NULL, 0, NULL, TRUE, FALSE, 'pending', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, NULL),
  (5, NULL, 'zalo_test_001', NULL, 'sv001@student.tuna.test', NULL, 'Phạm Gia Bảo', NULL, 'student', ARRAY[]::text[], '2300000001', 'DH23HTTT01', 'Hệ Thống Thông Tin', 26, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 1840, 6, 14, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, 1733300000000, 'K23'),
  (6, NULL, 'zalo_test_002', NULL, 'sv002@student.tuna.test', NULL, 'Võ Ngọc Anh', NULL, 'student', ARRAY[]::text[], '2300000002', 'DH23HTTT01', 'Hệ Thống Thông Tin', 20, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 960, 2, 9, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K23'),
  (7, NULL, 'zalo_test_003', NULL, 'sv003@student.tuna.test', NULL, 'Đặng Hoàng Long', NULL, 'student', ARRAY[]::text[], '2300000003', 'DH23HTTT01', 'Hệ Thống Thông Tin', 23, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 1, 'Ngôn từ không phù hợp trong cộng đồng', 420, 0, 4, 1, CURRENT_DATE - 9, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Ngôn từ không phù hợp trong cộng đồng', NULL, 'K23'),
  (8, NULL, 'zalo_test_004', NULL, 'sv004@student.tuna.test', NULL, 'Huỳnh Thị Mai', NULL, 'student', ARRAY[]::text[], '2300000004', 'DH24HTTT01', 'Hệ Thống Thông Tin', 9, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 300, 1, 3, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K24'),
  (9, NULL, 'zalo_test_005', NULL, 'sv005@student.tuna.test', NULL, 'Lý Quốc Thịnh', NULL, 'student', ARRAY[]::text[], '2300000005', 'DH24CNTT01', 'Công Nghệ Thông Tin', 13, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 2210, 21, 21, 0, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K24'),
  (10, NULL, 'zalo_test_006', NULL, 'sv006@student.tuna.test', NULL, 'Trương Bảo Ngọc', NULL, 'student', ARRAY[]::text[], '2300000006', 'DH24CNTT01', 'Công Nghệ Thông Tin', 6, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 80, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K24'),
  (11, NULL, 'zalo_test_007', NULL, 'sv007@student.tuna.test', NULL, 'Ngô Đức Tài', NULL, 'student', ARRAY[]::text[], '2300000007', NULL, 'Kỹ Thuật Phần Mềm', 0, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 40, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K25'),
  (12, NULL, 'zalo_test_008', NULL, 'sv008@student.tuna.test', NULL, 'Bùi Thanh Tâm (chờ duyệt)', NULL, 'student', ARRAY[]::text[], '2300000008', 'DH25KTPM01', 'Kỹ Thuật Phần Mềm', 0, NULL, TRUE, FALSE, 'pending', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K25'),
  (13, NULL, 'zalo_test_009', NULL, 'sv009@student.tuna.test', NULL, 'Châu Minh Khang (bị từ chối)', NULL, 'student', ARRAY[]::text[], '2300000009', 'DH23ABC99', 'Hệ Thống Thông Tin', 0, NULL, TRUE, FALSE, 'rejected', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K23'),
  (14, NULL, 'zalo_test_010', NULL, 'sv010@student.tuna.test', NULL, 'Tạ Văn Phúc (bị khóa chat)', NULL, 'student', ARRAY[]::text[], '2300000010', 'DH23HTTT01', 'Hệ Thống Thông Tin', 0, NULL, TRUE, TRUE, 'approved', TRUE, NOW() + INTERVAL '3 days', 'Spam liên tục trong nhóm cộng đồng', 3, 'Spam', 150, 0, 0, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Spam liên tục trong nhóm cộng đồng', NULL, 'K23'),
  (15, NULL, 'zalo_test_011', NULL, 'sv011@student.tuna.test', NULL, 'Lâm Thị Hồng (ngừng hoạt động)', NULL, 'student', ARRAY[]::text[], '2300000011', 'DH23HTTT01', 'Hệ Thống Thông Tin', 0, NULL, FALSE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE - 60, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K23'),
  (16, NULL, 'zalo_test_012', NULL, 'sv012@student.tuna.test', NULL, 'Đoàn Khánh Vy (hồ sơ cũ, chưa có khóa)', NULL, 'student', ARRAY[]::text[], '2300000012', 'DH23HTTT01', 'Hệ Thống Thông Tin', 0, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 610, 3, 7, 1, CURRENT_DATE, NULL, NULL, (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, NULL),
  (17, NULL, NULL, 'google_test_013', 'sv013@student.tuna.test', NULL, 'Hồ Tuấn Kiệt (đăng nhập Google)', NULL, 'student', ARRAY[]::text[], '2300000013', 'DH24CNTT01', 'Công Nghệ Thông Tin', 0, NULL, TRUE, TRUE, 'approved', FALSE, NULL, NULL, 0, NULL, 0, 0, 0, 1, CURRENT_DATE, '482913', NOW() + INTERVAL '5 minutes', (CURRENT_DATE - 120 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, NULL, 'K24');

-- user_avatars: ảnh đại diện tự tải lên (1-1 với users) (1 dòng)
INSERT INTO public.user_avatars (user_id, mime, data, updated_at) VALUES
  (5, 'image/png', decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAEVgH/1qOvIAAAAABJRU5ErkJggg==', 'base64'), (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- schedules: lịch học/thực hành/thi theo lớp (quá khứ + 14 ngày tới), lịch chung ngành-khóa, lịch lặp theo thứ, lịch cá nhân (22 dòng)
INSERT INTO public.schedules (id, schedule_scope, user_id, student_code, faculty_major, class_name, cohort, title, subject_code, curriculum_plan_id, credits, teacher_name, room, schedule_type, day_of_week, specific_date, start_period, end_period, time_slot, note, created_at) VALUES
  (1, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Mạng máy tính', 'CNTT205', 6, 3, 'ThS. Phan Quang Vinh', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE - 7)::int + 1), CURRENT_DATE - 7, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Mạng máy tính', 'CNTT205', 6, 3, 'ThS. Phan Quang Vinh', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE - 5)::int + 1), CURRENT_DATE - 5, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Cơ sở dữ liệu', 'HTTT204', 5, 3, 'ThS. Trần Minh Khoa', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE - 2)::int + 1), CURRENT_DATE - 2, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Cơ sở dữ liệu', 'HTTT204', 5, 3, 'ThS. Trần Minh Khoa', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 0)::int + 1), CURRENT_DATE, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Cơ sở dữ liệu', 'HTTT204', 5, 3, 'ThS. Trần Minh Khoa', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 2)::int + 1), CURRENT_DATE + 2, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Mạng máy tính', 'CNTT205', 6, 3, 'ThS. Phan Quang Vinh', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 5)::int + 1), CURRENT_DATE + 5, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Mạng máy tính', 'CNTT205', 6, 3, 'ThS. Phan Quang Vinh', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 7)::int + 1), CURRENT_DATE + 7, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Mạng máy tính', 'CNTT205', 6, 3, 'ThS. Phan Quang Vinh', 'B2.104', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 9)::int + 1), CURRENT_DATE + 9, 1, 4, 'Tiết 1 - 4', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Cơ sở dữ liệu', 'HTTT204', 5, 3, 'ThS. Trần Minh Khoa', 'Phòng máy A3', 'practice', (EXTRACT(ISODOW FROM CURRENT_DATE + 3)::int + 1), CURRENT_DATE + 3, 7, 9, 'Tiết 7 - 9', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', 'DH23HTTT01', 'K23', 'Cơ sở dữ liệu', 'HTTT204', 5, 3, 'ThS. Trần Minh Khoa', 'Hội trường C', 'exam', (EXTRACT(ISODOW FROM CURRENT_DATE + 10)::int + 1), CURRENT_DATE + 10, 1, 3, 'Tiết 1 - 3', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, 'academic', NULL, NULL, 'Công Nghệ Thông Tin', 'DH24CNTT01', 'K24', 'Lập trình Web', 'CNTT301', 17, 3, 'TS. Lê Thu Hà', 'B1.201', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE - 3)::int + 1), CURRENT_DATE - 3, 7, 10, 'Tiết 7 - 10', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, 'academic', NULL, NULL, 'Công Nghệ Thông Tin', 'DH24CNTT01', 'K24', 'Lập trình Web', 'CNTT301', 17, 3, 'TS. Lê Thu Hà', 'B1.201', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 1)::int + 1), CURRENT_DATE + 1, 7, 10, 'Tiết 7 - 10', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, 'academic', NULL, NULL, 'Công Nghệ Thông Tin', 'DH24CNTT01', 'K24', 'Lập trình Web', 'CNTT301', 17, 3, 'TS. Lê Thu Hà', 'B1.201', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 4)::int + 1), CURRENT_DATE + 4, 7, 10, 'Tiết 7 - 10', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, 'academic', NULL, NULL, 'Công Nghệ Thông Tin', 'DH24CNTT01', 'K24', 'Lập trình Web', 'CNTT301', 17, 3, 'TS. Lê Thu Hà', 'B1.201', 'study', (EXTRACT(ISODOW FROM CURRENT_DATE + 8)::int + 1), CURRENT_DATE + 8, 7, 10, 'Tiết 7 - 10', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, 'academic', NULL, NULL, 'Công Nghệ Thông Tin', 'DH24CNTT01', 'K24', 'Lập trình Web', 'CNTT301', 17, 3, 'TS. Lê Thu Hà', 'Hội trường B', 'exam', (EXTRACT(ISODOW FROM CURRENT_DATE + 12)::int + 1), CURRENT_DATE + 12, 7, 9, 'Tiết 7 - 9', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', NULL, 'K23', 'Sinh hoạt công dân đầu năm K23', NULL, NULL, 3, NULL, 'Hội trường lớn', 'custom', (EXTRACT(ISODOW FROM CURRENT_DATE + 6)::int + 1), CURRENT_DATE + 6, 1, 5, 'Tiết 1 - 5', 'Bắt buộc cho toàn khóa', (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, 'academic', NULL, NULL, 'Hệ Thống Thông Tin', NULL, NULL, 'Hội thảo nghề nghiệp ngành HTTT', NULL, NULL, 3, NULL, 'Hội trường lớn', 'custom', (EXTRACT(ISODOW FROM CURRENT_DATE + 11)::int + 1), CURRENT_DATE + 11, 7, 10, 'Tiết 7 - 10', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, 'academic', NULL, NULL, 'Công Nghệ Thông Tin', NULL, '2024', 'Kiểm tra giữa kỳ Mạng máy tính (khóa ghi "2024")', 'CNTT205', 16, 3, NULL, 'B1.105', 'exam', (EXTRACT(ISODOW FROM CURRENT_DATE + 5)::int + 1), CURRENT_DATE + 5, 1, 2, 'Tiết 1 - 2', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (19, 'academic', NULL, NULL, 'Kỹ Thuật Phần Mềm', 'DH25KTPM01', 'K25', 'Nhập môn công nghệ phần mềm', 'KTPM101', NULL, 3, NULL, 'A2.301', 'study', 3, NULL, 1, 3, 'Tiết 1 - 3', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (20, 'personal', 5, '2300000001', NULL, NULL, NULL, 'Học nhóm ôn CSDL', NULL, NULL, NULL, NULL, NULL, 'custom', (EXTRACT(ISODOW FROM CURRENT_DATE + 1)::int + 1), CURRENT_DATE + 1, NULL, NULL, '19:30 - 21:00', 'Thư viện tầng 2', (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (21, 'personal', 5, '2300000001', NULL, NULL, NULL, 'Tự luyện đề Mạng máy tính', NULL, NULL, NULL, NULL, NULL, 'practice', (EXTRACT(ISODOW FROM CURRENT_DATE + 3)::int + 1), CURRENT_DATE + 3, NULL, NULL, '20:00 - 21:00', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (22, 'personal', 9, '2300000005', NULL, NULL, NULL, 'Làm đồ án Web', NULL, NULL, NULL, NULL, NULL, 'custom', (EXTRACT(ISODOW FROM CURRENT_DATE + 0)::int + 1), CURRENT_DATE, NULL, NULL, '14:00 - 17:00', NULL, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- student_course_grades: điểm học phần, có 1 môn trượt (F) (18 dòng)
INSERT INTO public.student_course_grades (id, user_id, subject_code, subject_name, credits, grade_letter, grade_number, is_passed, semester_learned, academic_year, created_at) VALUES
  (1, 5, 'TT101', 'Tin học đại cương', 3, 'A', 4, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 5, 'TT102', 'Toán rời rạc', 3, 'B+', 3.5, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 5, 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4, 'A', 4, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 5, 'TT202', 'Kỹ năng mềm', 2, 'B', 3, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 6, 'TT101', 'Tin học đại cương', 3, 'B', 3, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 6, 'TT102', 'Toán rời rạc', 3, 'C+', 2.5, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 6, 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4, 'B+', 3.5, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 6, 'TT202', 'Kỹ năng mềm', 2, 'A', 4, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 7, 'TT101', 'Tin học đại cương', 3, 'C', 2, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, 7, 'TT102', 'Toán rời rạc', 3, 'D+', 1.5, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, 7, 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4, 'F', 0, FALSE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, 7, 'TT202', 'Kỹ năng mềm', 2, 'B', 3, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, 16, 'TT101', 'Tin học đại cương', 3, 'B+', 3.5, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, 16, 'TT102', 'Toán rời rạc', 3, 'B', 3, TRUE, 1, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, 16, 'TT201', 'Cấu trúc dữ liệu và giải thuật', 4, 'C', 2, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, 16, 'TT202', 'Kỹ năng mềm', 2, 'A', 4, TRUE, 2, '2023-2024', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, 9, 'TT101', 'Tin học đại cương', 3, 'A', 4, TRUE, 1, '2024-2025', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, 9, 'TT103', 'Giải tích', 3, 'B+', 3.5, TRUE, 1, '2024-2025', (CURRENT_DATE - 90 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- learning_timelines: lộ trình 8 ngày (3 ngày trước -> 4 ngày tới) của 3 SV, 3 mục tiêu khác nhau (24 dòng)
INSERT INTO public.learning_timelines (id, user_id, subject, goal_level, timeline_date, time_slot, task_type, title, description, duration_minutes, is_completed, action_target, created_at) VALUES
  (1, 5, 'Cơ sở dữ liệu', 'HocBong', CURRENT_DATE - 3, '19:30 - 20:15', 'doc_study', 'Đọc tài liệu: Cơ sở dữ liệu', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, TRUE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 5, 'Mạng máy tính', 'HocBong', CURRENT_DATE - 2, '20:30 - 21:15', 'quiz', 'Làm trắc nghiệm: Mạng máy tính', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, TRUE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 5, 'Cơ sở dữ liệu', 'HocBong', CURRENT_DATE - 1, '08:00 - 08:45', 'flashcard', 'Ôn thẻ ghi nhớ: Cơ sở dữ liệu', 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi', 15, TRUE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 5, 'Mạng máy tính', 'HocBong', CURRENT_DATE, '14:30 - 15:15', 'doc_study', 'Đọc tài liệu: Mạng máy tính', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, FALSE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 5, 'Cơ sở dữ liệu', 'HocBong', CURRENT_DATE + 1, '19:30 - 20:15', 'quiz', 'Làm trắc nghiệm: Cơ sở dữ liệu', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 5, 'Mạng máy tính', 'HocBong', CURRENT_DATE + 2, '20:30 - 21:15', 'flashcard', 'Ôn thẻ ghi nhớ: Mạng máy tính', 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 5, 'Cơ sở dữ liệu', 'HocBong', CURRENT_DATE + 3, '08:00 - 08:45', 'doc_study', 'Đọc tài liệu: Cơ sở dữ liệu', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, FALSE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 5, 'Mạng máy tính', 'HocBong', CURRENT_DATE + 4, '14:30 - 15:15', 'quiz', 'Làm trắc nghiệm: Mạng máy tính', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE - 3, '19:30 - 20:15', 'doc_study', 'Đọc tài liệu: Lập trình Web', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, TRUE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE - 2, '20:30 - 21:15', 'quiz', 'Làm trắc nghiệm: Lập trình Web', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, TRUE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE - 1, '08:00 - 08:45', 'flashcard', 'Ôn thẻ ghi nhớ: Lập trình Web', 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi', 15, TRUE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE, '14:30 - 15:15', 'doc_study', 'Đọc tài liệu: Lập trình Web', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, TRUE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE + 1, '19:30 - 20:15', 'quiz', 'Làm trắc nghiệm: Lập trình Web', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE + 2, '20:30 - 21:15', 'flashcard', 'Ôn thẻ ghi nhớ: Lập trình Web', 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE + 3, '08:00 - 08:45', 'doc_study', 'Đọc tài liệu: Lập trình Web', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, FALSE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, 9, 'Lập trình Web', 'KhaGioi', CURRENT_DATE + 4, '14:30 - 15:15', 'quiz', 'Làm trắc nghiệm: Lập trình Web', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, 6, 'Cơ sở dữ liệu', 'QuaMon', CURRENT_DATE - 3, '19:30 - 20:15', 'doc_study', 'Đọc tài liệu: Cơ sở dữ liệu', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, TRUE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, 6, 'Mạng máy tính', 'QuaMon', CURRENT_DATE - 2, '20:30 - 21:15', 'quiz', 'Làm trắc nghiệm: Mạng máy tính', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, TRUE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (19, 6, 'Cơ sở dữ liệu', 'QuaMon', CURRENT_DATE - 1, '08:00 - 08:45', 'flashcard', 'Ôn thẻ ghi nhớ: Cơ sở dữ liệu', 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi', 15, TRUE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (20, 6, 'Mạng máy tính', 'QuaMon', CURRENT_DATE, '14:30 - 15:15', 'doc_study', 'Đọc tài liệu: Mạng máy tính', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, FALSE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (21, 6, 'Cơ sở dữ liệu', 'QuaMon', CURRENT_DATE + 1, '19:30 - 20:15', 'quiz', 'Làm trắc nghiệm: Cơ sở dữ liệu', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (22, 6, 'Mạng máy tính', 'QuaMon', CURRENT_DATE + 2, '20:30 - 21:15', 'flashcard', 'Ôn thẻ ghi nhớ: Mạng máy tính', 'Ghi nhớ nhanh các định nghĩa & thuật ngữ cốt lõi', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (23, 6, 'Cơ sở dữ liệu', 'QuaMon', CURRENT_DATE + 3, '08:00 - 08:45', 'doc_study', 'Đọc tài liệu: Cơ sở dữ liệu', 'Đọc hiểu kiến thức nền tảng & slide lý thuyết', 30, FALSE, 'docs', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (24, 6, 'Mạng máy tính', 'QuaMon', CURRENT_DATE + 4, '14:30 - 15:15', 'quiz', 'Làm trắc nghiệm: Mạng máy tính', 'Thực hành làm đề trắc nghiệm củng cố kiến thức', 15, FALSE, 'tasks', (CURRENT_DATE - 4 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- streak_logs: ngày có học, khớp current_streak của SV (41 dòng)
INSERT INTO public.streak_logs (id, user_id, activity_date, xp_earned, created_at) VALUES
  (1, 5, CURRENT_DATE, 20, (CURRENT_DATE + 0 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 5, CURRENT_DATE - 1, 30, (CURRENT_DATE - 1 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 5, CURRENT_DATE - 2, 40, (CURRENT_DATE - 2 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 5, CURRENT_DATE - 3, 20, (CURRENT_DATE - 3 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 5, CURRENT_DATE - 4, 30, (CURRENT_DATE - 4 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 5, CURRENT_DATE - 5, 40, (CURRENT_DATE - 5 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 5, CURRENT_DATE - 8, 40, (CURRENT_DATE - 8 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 5, CURRENT_DATE - 9, 20, (CURRENT_DATE - 9 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 5, CURRENT_DATE - 10, 30, (CURRENT_DATE - 10 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, 6, CURRENT_DATE - 1, 30, (CURRENT_DATE - 1 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, 6, CURRENT_DATE - 2, 40, (CURRENT_DATE - 2 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, 6, CURRENT_DATE - 6, 20, (CURRENT_DATE - 6 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, 7, CURRENT_DATE - 9, 20, (CURRENT_DATE - 9 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, 7, CURRENT_DATE - 10, 30, (CURRENT_DATE - 10 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, 7, CURRENT_DATE - 11, 40, (CURRENT_DATE - 11 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, 7, CURRENT_DATE - 12, 20, (CURRENT_DATE - 12 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, 8, CURRENT_DATE, 20, (CURRENT_DATE + 0 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, 9, CURRENT_DATE, 20, (CURRENT_DATE + 0 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (19, 9, CURRENT_DATE - 1, 30, (CURRENT_DATE - 1 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (20, 9, CURRENT_DATE - 2, 40, (CURRENT_DATE - 2 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (21, 9, CURRENT_DATE - 3, 20, (CURRENT_DATE - 3 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (22, 9, CURRENT_DATE - 4, 30, (CURRENT_DATE - 4 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (23, 9, CURRENT_DATE - 5, 40, (CURRENT_DATE - 5 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (24, 9, CURRENT_DATE - 6, 20, (CURRENT_DATE - 6 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (25, 9, CURRENT_DATE - 7, 30, (CURRENT_DATE - 7 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (26, 9, CURRENT_DATE - 8, 40, (CURRENT_DATE - 8 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (27, 9, CURRENT_DATE - 9, 20, (CURRENT_DATE - 9 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (28, 9, CURRENT_DATE - 10, 30, (CURRENT_DATE - 10 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (29, 9, CURRENT_DATE - 11, 40, (CURRENT_DATE - 11 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (30, 9, CURRENT_DATE - 12, 20, (CURRENT_DATE - 12 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (31, 9, CURRENT_DATE - 13, 30, (CURRENT_DATE - 13 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (32, 9, CURRENT_DATE - 14, 40, (CURRENT_DATE - 14 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (33, 9, CURRENT_DATE - 15, 20, (CURRENT_DATE - 15 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (34, 9, CURRENT_DATE - 16, 30, (CURRENT_DATE - 16 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (35, 9, CURRENT_DATE - 17, 40, (CURRENT_DATE - 17 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (36, 9, CURRENT_DATE - 18, 20, (CURRENT_DATE - 18 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (37, 9, CURRENT_DATE - 19, 30, (CURRENT_DATE - 19 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (38, 9, CURRENT_DATE - 20, 40, (CURRENT_DATE - 20 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (39, 16, CURRENT_DATE, 20, (CURRENT_DATE + 0 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (40, 16, CURRENT_DATE - 1, 30, (CURRENT_DATE - 1 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (41, 16, CURRENT_DATE - 2, 40, (CURRENT_DATE - 2 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- admin_library_resources: 3 bài giảng có nội dung, 1 video, 1 tài liệu tham khảo chưa đăng (5 dòng)
INSERT INTO public.admin_library_resources (id, faculty_majors, academic_year, semester, subject_name, is_reference, resource_type, title, file_type, file_size, download_url, embed_url, duration, author, created_at, sub_category, is_published, view_count, download_count, curriculum_subject_code) VALUES
  (1, ARRAY['Hệ Thống Thông Tin']::text[], 1, 3, 'Cơ sở dữ liệu', FALSE, 'doc', 'Bài giảng Cơ sở dữ liệu - Chương 1-4', 'PDF', '1.9 MB', 'https://example.com/tuna-test/HTTT204.pdf', NULL, NULL, 'ThS. Trần Minh Khoa', (CURRENT_DATE - 39 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'lecture_slide', TRUE, 30, 7, 'HTTT204'),
  (2, ARRAY['Hệ Thống Thông Tin', 'Công Nghệ Thông Tin', 'Kỹ Thuật Phần Mềm']::text[], 2, 1, 'Lập trình Web', FALSE, 'doc', 'Giáo trình Lập trình Web căn bản', 'PDF', '2.6 MB', 'https://example.com/tuna-test/CNTT301.pdf', NULL, NULL, 'TS. Lê Thu Hà', (CURRENT_DATE - 38 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'lecture_slide', TRUE, 60, 14, 'CNTT301'),
  (3, ARRAY['Hệ Thống Thông Tin', 'Công Nghệ Thông Tin', 'Kỹ Thuật Phần Mềm']::text[], 2, 2, 'Mạng máy tính', FALSE, 'doc', 'Slide Mạng máy tính - Mô hình TCP/IP', 'PDF', '3.3 MB', 'https://example.com/tuna-test/CNTT205.pdf', NULL, NULL, 'ThS. Trần Minh Khoa', (CURRENT_DATE - 37 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'lecture_slide', TRUE, 90, 21, 'CNTT205'),
  (4, ARRAY['Hệ Thống Thông Tin']::text[], 1, 3, 'Cơ sở dữ liệu', FALSE, 'video', 'Video: Chuẩn hóa dữ liệu 1NF - 3NF', 'MP4', NULL, '#', 'https://www.youtube.com/embed/tuna-test', '18:42', 'ThS. Trần Minh Khoa', (CURRENT_DATE - 10 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'video_lecture', TRUE, 12, 0, 'HTTT204'),
  (5, ARRAY['Hệ Thống Thông Tin', 'Công Nghệ Thông Tin', 'Kỹ Thuật Phần Mềm']::text[], 2, 1, 'Lập trình Web', TRUE, 'doc', 'Tài liệu tham khảo: MDN Web Docs (bản nháp, chưa đăng)', 'PDF', '2.6 MB', 'https://example.com/tuna-test/CNTT301.pdf', NULL, NULL, 'TS. Lê Thu Hà', (CURRENT_DATE - 2 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'reference', FALSE, 0, 0, 'CNTT301');

-- user_documents: tài liệu SV tải lên (có 1 tài liệu rỗng) (3 dòng)
INSERT INTO public.user_documents (id, user_id, name, size, content, download_url, created_at, subject, type) VALUES
  ('doc_test_s1_ghichu', 5, 'Ghi chú SQL của Bảo.txt', '2 KB', 'Ghi chú cá nhân về SQL. INNER JOIN chỉ lấy các dòng khớp ở cả hai bảng. Hàm COUNT(*) đếm mọi dòng, COUNT(cột) bỏ qua giá trị NULL. Giao dịch (transaction) đảm bảo tính nguyên tử: hoặc tất cả câu lệnh thành công, hoặc không câu nào được ghi.', '', (CURRENT_DATE - 6 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Cơ sở dữ liệu', 'TXT'),
  ('doc_test_s5_tomtat', 9, 'Tóm tắt AI - Lập trình Web', '1 KB', 'Tóm tắt: HTML tạo cấu trúc, CSS tạo giao diện, JavaScript tạo tương tác. Dùng fetch để gọi API, xử lý mã trạng thái 401/403/404.', '', (CURRENT_DATE - 6 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Lập trình Web', 'AI_SUMMARY'),
  ('doc_test_s2_rong', 6, 'Đề cương rỗng.docx', '1 KB', '', '', (CURRENT_DATE - 6 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, 'DOCX');

-- doc_index: học liệu công khai lib:<id>, tài liệu riêng user:<id>, nội dung dán content:<hash> (5 dòng)
INSERT INTO public.doc_index (doc_key, owner_user_id, visibility, title, subject, doc_hash, chunk_count, updated_at) VALUES
  ('lib:1', NULL, 'public', 'Bài giảng Cơ sở dữ liệu - Chương 1-4', 'Cơ sở dữ liệu', '95081d2c5cd38f13266c3d5ac6b3283601416b19994a4dea3cd60e3742ff70df', 4, (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('lib:2', NULL, 'public', 'Giáo trình Lập trình Web căn bản', 'Lập trình Web', 'ec2974770c0a7a6179766e587bac99b08003973b98a88db7b2a5eb69141f25a5', 4, (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('lib:3', NULL, 'public', 'Slide Mạng máy tính - Mô hình TCP/IP', 'Mạng máy tính', '299cad24711499267ce532ecbcfeb97d813f80b18c3d56888dfeaca71511c969', 4, (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('user:doc_test_s1_ghichu', 5, 'private', 'Ghi chú SQL của Bảo.txt', 'Cơ sở dữ liệu', 'c72666756b9812a461eb1a21088b402dcc2d68b29b1e0989c4f6b8844d3c7f3f', 1, (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('content:5912538c3a5c2163', 6, 'private', 'Nội dung dán: Tổng quan CSDL', 'Cơ sở dữ liệu', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 1, (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- chunk_texts: chữ của các đoạn thuộc học liệu công khai (tài liệu riêng không lưu chữ) (12 dòng)
INSERT INTO public.chunk_texts (chunk_hash, text, created_at) VALUES
  ('5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'Chương 1. Tổng quan về cơ sở dữ liệu. Cơ sở dữ liệu là tập hợp dữ liệu có cấu trúc, liên quan với nhau, được lưu trữ để nhiều người dùng chia sẻ. Hệ quản trị cơ sở dữ liệu (DBMS) là phần mềm giúp định nghĩa, tạo lập, cập nhật và truy vấn dữ liệu. Ưu điểm chính: giảm dư thừa, đảm bảo nhất quán, chia sẻ dữ liệu và kiểm soát truy cập.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 'Chương 2. Mô hình thực thể - liên kết (ER). Thực thể là đối tượng cần quản lý, thuộc tính mô tả thực thể, khóa là thuộc tính xác định duy nhất một thực thể. Liên kết có bản số 1-1, 1-N hoặc N-N. Liên kết N-N khi chuyển sang mô hình quan hệ phải tách thành một bảng trung gian chứa khóa của hai bên.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'Chương 3. Mô hình quan hệ và ràng buộc toàn vẹn. Quan hệ là một bảng gồm các bộ (dòng) và thuộc tính (cột). Khóa chính không được rỗng và không trùng. Khóa ngoại tham chiếu tới khóa chính của bảng khác, đảm bảo toàn vẹn tham chiếu. Khi xóa dòng cha, có thể chọn CASCADE (xóa theo), SET NULL hoặc RESTRICT (chặn xóa).', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 'Chương 4. Ngôn ngữ SQL. Câu lệnh SELECT dùng để truy vấn, WHERE lọc dòng, GROUP BY gom nhóm, HAVING lọc nhóm sau khi gom, ORDER BY sắp xếp. JOIN nối các bảng theo điều kiện; LEFT JOIN giữ mọi dòng bảng bên trái kể cả khi không khớp. Chỉ mục (INDEX) giúp tăng tốc truy vấn nhưng làm chậm thao tác ghi.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 'Bài 1. HTML là ngôn ngữ đánh dấu mô tả cấu trúc trang web bằng các thẻ như h1, p, a, img. Thẻ a tạo liên kết qua thuộc tính href; thẻ img cần thuộc tính alt để mô tả ảnh cho trình đọc màn hình. HTML ngữ nghĩa (header, nav, main, footer) giúp trang dễ tiếp cận và tốt cho công cụ tìm kiếm.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 'Bài 2. CSS định dạng giao diện. Bộ chọn lớp viết bằng dấu chấm, bộ chọn id viết bằng dấu thăng. Độ ưu tiên: id cao hơn lớp, lớp cao hơn thẻ. Flexbox sắp xếp phần tử theo một chiều; Grid sắp xếp theo hai chiều. Media query giúp giao diện thay đổi theo bề rộng màn hình (responsive).', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 'Bài 3. JavaScript làm trang web có tương tác. Biến khai báo bằng let hoặc const; const không cho gán lại. Sự kiện click được bắt bằng addEventListener. Hàm async kết hợp await giúp viết mã bất đồng bộ dễ đọc, ví dụ gọi API bằng fetch rồi chờ kết quả.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 'Bài 4. Giao tiếp với máy chủ qua HTTP. Phương thức GET lấy dữ liệu, POST tạo mới, PUT cập nhật, DELETE xóa. Mã trạng thái 200 là thành công, 401 là chưa đăng nhập, 403 là không có quyền, 404 là không tìm thấy, 500 là lỗi máy chủ. API REST thường trả dữ liệu dạng JSON.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 'Phần 1. Mô hình OSI gồm 7 tầng: Vật lý, Liên kết dữ liệu, Mạng, Giao vận, Phiên, Trình diễn, Ứng dụng. Mô hình TCP/IP gọn hơn với 4 tầng: Truy cập mạng, Internet, Giao vận, Ứng dụng. Mỗi tầng chỉ giao tiếp với tầng ngay trên và ngay dưới nó.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 'Phần 2. Địa chỉ IPv4 dài 32 bit, viết thành 4 số thập phân cách nhau bằng dấu chấm. Mặt nạ mạng con xác định phần mạng và phần máy. Ví dụ 192.168.1.0/24 có 256 địa chỉ, trong đó 254 địa chỉ gán được cho máy vì trừ địa chỉ mạng và địa chỉ quảng bá.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 'Phần 3. Tầng giao vận có hai giao thức chính. TCP hướng kết nối, bắt tay ba bước, đảm bảo dữ liệu đến đủ và đúng thứ tự, phù hợp web và email. UDP không kết nối, không đảm bảo tin cậy nhưng nhanh, phù hợp gọi video và trò chơi trực tuyến.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  ('3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 'Phần 4. Tầng ứng dụng. DNS phân giải tên miền thành địa chỉ IP. HTTP dùng cổng 80, HTTPS dùng cổng 443 và mã hóa bằng TLS. DHCP cấp địa chỉ IP tự động cho máy khi vào mạng.', (CURRENT_DATE - 5 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- doc_chunks: thứ tự đoạn của từng tài liệu (14 dòng)
INSERT INTO public.doc_chunks (doc_key, position, chunk_hash, char_count) VALUES
  ('lib:1', 0, '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 333),
  ('lib:1', 1, '1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 298),
  ('lib:1', 2, 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 316),
  ('lib:1', 3, '7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 300),
  ('lib:2', 0, 'f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 288),
  ('lib:2', 1, '7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 281),
  ('lib:2', 2, '5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 250),
  ('lib:2', 3, '38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 268),
  ('lib:3', 0, 'b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 241),
  ('lib:3', 1, '78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 247),
  ('lib:3', 2, '06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 238),
  ('lib:3', 3, '3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 172),
  ('user:doc_test_s1_ghichu', 0, 'c72666756b9812a461eb1a21088b402dcc2d68b29b1e0989c4f6b8844d3c7f3f', 240),
  ('content:5912538c3a5c2163', 0, '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 333);

-- questions: 36 câu trắc nghiệm + 24 thẻ ghi nhớ (bậc Dễ và Căn bản) gắn đoạn, cùng câu cũ/soạn tay/nghi vấn/riêng tư/chuyển tiếp (67 dòng)
INSERT INTO public.questions (id, subject, subject_code, difficulty, question, options, answer, explain, flashcard_data, is_verified, usage_count, created_at, chunk_hash, kind, prompt_version, status, visibility, origin, report_count) VALUES
  (1, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'Hệ quản trị cơ sở dữ liệu (DBMS) là gì?', '["A. Phần mềm giúp định nghĩa, tạo lập, cập nhật và truy vấn dữ liệu","B. Một tệp Excel chứa dữ liệu","C. Thiết bị phần cứng lưu trữ dữ liệu","D. Ngôn ngữ lập trình hướng đối tượng"]'::jsonb, 'A', 'DBMS là phần mềm quản lý toàn bộ vòng đời dữ liệu.', NULL, TRUE, 0, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'quiz', 1, 'active', 'public', 'ai', 0),
  (2, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Ưu điểm nào sau đây KHÔNG phải của cách tiếp cận cơ sở dữ liệu?', '["A. Giảm dư thừa dữ liệu","B. Đảm bảo nhất quán dữ liệu","C. Tăng số bản sao dữ liệu ở mỗi phòng ban","D. Kiểm soát truy cập tập trung"]'::jsonb, 'C', 'Tăng bản sao là nhược điểm của hệ thống tệp truyền thống.', NULL, FALSE, 28, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'quiz', 1, 'active', 'public', 'ai', 0),
  (3, 'Cơ sở dữ liệu', 'HTTT204', 'Nâng cao', 'Vì sao lưu dữ liệu tập trung trong DBMS giúp đảm bảo tính nhất quán?', '["A. Vì dữ liệu được nén nhỏ hơn","B. Vì mỗi dữ liệu chỉ lưu một nơi nên cập nhật một lần là đồng bộ","C. Vì DBMS tự sao lưu mỗi giờ","D. Vì người dùng không thể đọc dữ liệu"]'::jsonb, 'B', 'Một bản duy nhất nên không có bản cũ lệch với bản mới.', NULL, FALSE, 16, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'quiz', 1, 'active', 'public', 'ai', 0),
  (4, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'DBMS', '[]'::jsonb, '', '', '{"front":"DBMS","back":"Database Management System: phần mềm định nghĩa, tạo lập, cập nhật và truy vấn cơ sở dữ liệu."}'::jsonb, FALSE, 3, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (5, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'DBMS là gì?', '[]'::jsonb, '', '', '{"front":"DBMS là gì?","back":"Database Management System: phần mềm định nghĩa, tạo lập, cập nhật và truy vấn cơ sở dữ liệu."}'::jsonb, FALSE, 3, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (6, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'Trong mô hình ER, thuộc tính xác định duy nhất một thực thể gọi là gì?', '["A. Thuộc tính đa trị","B. Khóa","C. Thuộc tính dẫn xuất","D. Liên kết"]'::jsonb, 'B', 'Khóa giúp phân biệt các thực thể với nhau.', NULL, TRUE, 35, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 'quiz', 1, 'active', 'public', 'ai', 0),
  (7, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Liên kết giữa Sinh viên và Môn học (một SV học nhiều môn, một môn có nhiều SV) có bản số nào?', '["A. 1-1","B. 1-N","C. N-N","D. Không có liên kết"]'::jsonb, 'C', 'Hai chiều đều "nhiều" nên là N-N.', NULL, FALSE, 12, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 'quiz', 1, 'active', 'public', 'ai', 0),
  (8, 'Cơ sở dữ liệu', 'HTTT204', 'Nâng cao', 'Khi chuyển liên kết N-N sang mô hình quan hệ, cách làm đúng là gì?', '["A. Gộp hai thực thể thành một bảng","B. Thêm khóa ngoại vào một trong hai bảng","C. Tạo bảng trung gian chứa khóa của cả hai bên","D. Bỏ liên kết đi"]'::jsonb, 'C', 'Bảng trung gian (ví dụ: dang_ky) giữ cặp khóa của hai thực thể.', NULL, FALSE, 35, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 'quiz', 1, 'active', 'public', 'ai', 0),
  (9, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'Bản số liên kết', '[]'::jsonb, '', '', '{"front":"Bản số liên kết","back":"Số thực thể tối đa tham gia mỗi bên của liên kết: 1-1, 1-N, N-N."}'::jsonb, FALSE, 19, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (10, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Bản số liên kết là gì?', '[]'::jsonb, '', '', '{"front":"Bản số liên kết là gì?","back":"Số thực thể tối đa tham gia mỗi bên của liên kết: 1-1, 1-N, N-N."}'::jsonb, FALSE, 19, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '1d14a33420561a6a381a42173c4dfc0c34421fb6ceefe02a1b351c521360a973', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (11, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'Khóa chính của một bảng phải thỏa điều kiện nào?', '["A. Được phép rỗng","B. Không rỗng và không trùng","C. Luôn là kiểu chuỗi","D. Phải có ít nhất hai cột"]'::jsonb, 'B', 'Khóa chính bắt buộc NOT NULL và UNIQUE.', NULL, TRUE, 27, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'quiz', 1, 'active', 'public', 'ai', 0),
  (12, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Khóa ngoại dùng để đảm bảo loại ràng buộc nào?', '["A. Toàn vẹn miền giá trị","B. Toàn vẹn tham chiếu","C. Ràng buộc định dạng ngày","D. Ràng buộc mật khẩu"]'::jsonb, 'B', 'Khóa ngoại phải trỏ tới một dòng có thật ở bảng cha.', NULL, FALSE, 36, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'quiz', 1, 'active', 'public', 'ai', 0),
  (13, 'Cơ sở dữ liệu', 'HTTT204', 'Nâng cao', 'Muốn giữ lại dòng con nhưng bỏ liên kết khi xóa dòng cha, nên dùng tùy chọn nào?', '["A. ON DELETE CASCADE","B. ON DELETE RESTRICT","C. ON DELETE SET NULL","D. ON UPDATE CASCADE"]'::jsonb, 'C', 'SET NULL giữ dòng con, đặt cột khóa ngoại về NULL.', NULL, FALSE, 27, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'quiz', 1, 'active', 'public', 'ai', 0),
  (14, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'ON DELETE CASCADE', '[]'::jsonb, '', '', '{"front":"ON DELETE CASCADE","back":"Khi xóa dòng cha thì các dòng con tham chiếu tới nó cũng bị xóa theo."}'::jsonb, FALSE, 5, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (15, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'ON DELETE CASCADE là gì?', '[]'::jsonb, '', '', '{"front":"ON DELETE CASCADE là gì?","back":"Khi xóa dòng cha thì các dòng con tham chiếu tới nó cũng bị xóa theo."}'::jsonb, FALSE, 5, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (16, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'Mệnh đề nào dùng để sắp xếp kết quả truy vấn?', '["A. GROUP BY","B. ORDER BY","C. WHERE","D. HAVING"]'::jsonb, 'B', 'ORDER BY sắp xếp tăng hoặc giảm dần.', NULL, TRUE, 12, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 'quiz', 1, 'active', 'public', 'ai', 0),
  (17, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Điểm khác nhau giữa WHERE và HAVING là gì?', '["A. WHERE lọc nhóm, HAVING lọc dòng","B. WHERE lọc dòng trước khi gom nhóm, HAVING lọc nhóm sau khi gom","C. Hai mệnh đề giống hệt nhau","D. HAVING chỉ dùng với JOIN"]'::jsonb, 'B', 'HAVING làm việc trên kết quả GROUP BY.', NULL, FALSE, 33, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 'quiz', 1, 'active', 'public', 'ai', 0),
  (18, 'Cơ sở dữ liệu', 'HTTT204', 'Nâng cao', 'Vì sao không nên tạo chỉ mục cho mọi cột?', '["A. Vì chỉ mục làm sai kết quả truy vấn","B. Vì chỉ mục tốn chỗ và làm chậm INSERT/UPDATE/DELETE","C. Vì PostgreSQL không hỗ trợ nhiều chỉ mục","D. Vì chỉ mục xóa dữ liệu cũ"]'::jsonb, 'B', 'Mỗi lần ghi phải cập nhật thêm mọi chỉ mục liên quan.', NULL, FALSE, 37, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 'quiz', 1, 'active', 'public', 'ai', 0),
  (19, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'LEFT JOIN', '[]'::jsonb, '', '', '{"front":"LEFT JOIN","back":"Giữ mọi dòng của bảng bên trái; cột của bảng bên phải là NULL nếu không khớp."}'::jsonb, FALSE, 18, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (20, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'LEFT JOIN là gì?', '[]'::jsonb, '', '', '{"front":"LEFT JOIN là gì?","back":"Giữ mọi dòng của bảng bên trái; cột của bảng bên phải là NULL nếu không khớp."}'::jsonb, FALSE, 18, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7d56c16314ea69989c3aaeed1462f6e60008be7115129da6f1d1cd436c2bedd0', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (21, 'Lập trình Web', 'CNTT301', 'Dễ', 'Thẻ HTML nào dùng để tạo liên kết?', '["A. <img>","B. <a>","C. <p>","D. <div>"]'::jsonb, 'B', 'Thẻ a cùng thuộc tính href tạo siêu liên kết.', NULL, TRUE, 35, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 'quiz', 1, 'active', 'public', 'ai', 0),
  (22, 'Lập trình Web', 'CNTT301', 'Căn bản', 'Thuộc tính alt của thẻ img có tác dụng gì?', '["A. Đổi kích thước ảnh","B. Mô tả ảnh cho trình đọc màn hình và khi ảnh lỗi","C. Tạo hiệu ứng động","D. Nén ảnh"]'::jsonb, 'B', 'alt phục vụ khả năng tiếp cận.', NULL, FALSE, 9, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 'quiz', 1, 'active', 'public', 'ai', 0),
  (23, 'Lập trình Web', 'CNTT301', 'Nâng cao', 'Lợi ích chính của việc dùng thẻ ngữ nghĩa như <main>, <nav> là gì?', '["A. Trang tải nhanh gấp đôi","B. Trình duyệt tự thêm CSS đẹp","C. Trình đọc màn hình và công cụ tìm kiếm hiểu đúng cấu trúc trang","D. Không cần viết CSS nữa"]'::jsonb, 'C', 'Ngữ nghĩa giúp máy hiểu vai trò từng vùng.', NULL, FALSE, 34, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 'quiz', 1, 'active', 'public', 'ai', 0),
  (24, 'Lập trình Web', 'CNTT301', 'Dễ', 'HTML ngữ nghĩa', '[]'::jsonb, '', '', '{"front":"HTML ngữ nghĩa","back":"Dùng thẻ mô tả đúng vai trò (header, nav, main, footer) thay vì chỉ dùng div."}'::jsonb, FALSE, 11, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (25, 'Lập trình Web', 'CNTT301', 'Căn bản', 'HTML ngữ nghĩa là gì?', '[]'::jsonb, '', '', '{"front":"HTML ngữ nghĩa là gì?","back":"Dùng thẻ mô tả đúng vai trò (header, nav, main, footer) thay vì chỉ dùng div."}'::jsonb, FALSE, 11, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'f555e4a6e93d365e3ce42de4ebfa521936dacd5ec9be992857bb43da90cd0dbb', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (26, 'Lập trình Web', 'CNTT301', 'Dễ', 'Bộ chọn lớp trong CSS được viết như thế nào?', '["A. #ten","B. .ten","C. @ten","D. *ten"]'::jsonb, 'B', 'Dấu chấm cho lớp, dấu thăng cho id.', NULL, TRUE, 6, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 'quiz', 1, 'active', 'public', 'ai', 0),
  (27, 'Lập trình Web', 'CNTT301', 'Căn bản', 'Bộ chọn nào có độ ưu tiên cao nhất trong các lựa chọn sau?', '["A. p","B. .note","C. #main","D. div p"]'::jsonb, 'C', 'id có độ ưu tiên cao hơn lớp và thẻ.', NULL, FALSE, 0, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 'quiz', 1, 'active', 'public', 'ai', 0),
  (28, 'Lập trình Web', 'CNTT301', 'Nâng cao', 'Muốn bố cục đổi từ 3 cột sang 1 cột trên điện thoại, nên dùng gì?', '["A. Thẻ <table>","B. Media query kết hợp Grid hoặc Flexbox","C. Thuộc tính alt","D. JavaScript alert"]'::jsonb, 'B', 'Media query áp dụng CSS khác theo bề rộng màn hình.', NULL, FALSE, 1, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 'quiz', 1, 'active', 'public', 'ai', 0),
  (29, 'Lập trình Web', 'CNTT301', 'Dễ', 'Media query', '[]'::jsonb, '', '', '{"front":"Media query","back":"Quy tắc CSS chỉ áp dụng khi màn hình thỏa điều kiện, ví dụ max-width: 600px."}'::jsonb, FALSE, 19, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (30, 'Lập trình Web', 'CNTT301', 'Căn bản', 'Media query là gì?', '[]'::jsonb, '', '', '{"front":"Media query là gì?","back":"Quy tắc CSS chỉ áp dụng khi màn hình thỏa điều kiện, ví dụ max-width: 600px."}'::jsonb, FALSE, 19, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '7b69c21307ca62247ab80c03ca5f8483c1456b70b6750fc702d7d6ecd8edf4a4', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (31, 'Lập trình Web', 'CNTT301', 'Dễ', 'Từ khóa nào khai báo biến không thể gán lại giá trị?', '["A. var","B. let","C. const","D. static"]'::jsonb, 'C', 'const không cho gán lại tham chiếu.', NULL, TRUE, 32, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 'quiz', 1, 'active', 'public', 'ai', 0),
  (32, 'Lập trình Web', 'CNTT301', 'Căn bản', 'Phương thức nào dùng để gắn hàm xử lý sự kiện click?', '["A. addEventListener","B. getElementById","C. querySelectorAll","D. appendChild"]'::jsonb, 'A', 'addEventListener("click", handler).', NULL, FALSE, 34, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 'quiz', 1, 'active', 'public', 'ai', 0),
  (33, 'Lập trình Web', 'CNTT301', 'Nâng cao', 'Từ khóa await chỉ dùng được ở đâu (ngoài module cấp cao nhất)?', '["A. Trong hàm khai báo async","B. Trong mọi vòng lặp for","C. Trong thẻ <style>","D. Trong câu lệnh switch"]'::jsonb, 'A', 'await phải nằm trong hàm async.', NULL, FALSE, 21, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 'quiz', 1, 'active', 'public', 'ai', 0),
  (34, 'Lập trình Web', 'CNTT301', 'Dễ', 'async/await', '[]'::jsonb, '', '', '{"front":"async/await","back":"Cú pháp viết mã bất đồng bộ như tuần tự; await chờ Promise hoàn tất."}'::jsonb, FALSE, 16, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (35, 'Lập trình Web', 'CNTT301', 'Căn bản', 'async/await là gì?', '[]'::jsonb, '', '', '{"front":"async/await là gì?","back":"Cú pháp viết mã bất đồng bộ như tuần tự; await chờ Promise hoàn tất."}'::jsonb, FALSE, 16, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5515d21e65b7532107639f2279c7b0df3d21e34ac6a5c7a40661cf1c39864ef0', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (36, 'Lập trình Web', 'CNTT301', 'Dễ', 'Phương thức HTTP nào thường dùng để tạo mới dữ liệu?', '["A. GET","B. POST","C. DELETE","D. HEAD"]'::jsonb, 'B', 'POST gửi dữ liệu để tạo mới.', NULL, TRUE, 34, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 'quiz', 1, 'active', 'public', 'ai', 0),
  (37, 'Lập trình Web', 'CNTT301', 'Căn bản', 'Mã trạng thái 403 nghĩa là gì?', '["A. Không tìm thấy","B. Lỗi máy chủ","C. Đã đăng nhập nhưng không có quyền","D. Thành công"]'::jsonb, 'C', '401 là chưa đăng nhập, 403 là không đủ quyền.', NULL, FALSE, 39, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 'quiz', 1, 'active', 'public', 'ai', 0),
  (38, 'Lập trình Web', 'CNTT301', 'Nâng cao', 'Người dùng đã đăng nhập gọi API xóa bài của người khác, máy chủ nên trả mã nào?', '["A. 200","B. 201","C. 403","D. 304"]'::jsonb, 'C', 'Đã xác thực nhưng không có quyền thao tác trên tài nguyên đó.', NULL, FALSE, 14, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 'quiz', 1, 'active', 'public', 'ai', 0),
  (39, 'Lập trình Web', 'CNTT301', 'Dễ', 'HTTP 401 và 403', '[]'::jsonb, '', '', '{"front":"HTTP 401 và 403","back":"401: chưa xác thực (chưa đăng nhập). 403: đã xác thực nhưng không có quyền."}'::jsonb, FALSE, 6, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (40, 'Lập trình Web', 'CNTT301', 'Căn bản', 'HTTP 401 và 403 là gì?', '[]'::jsonb, '', '', '{"front":"HTTP 401 và 403 là gì?","back":"401: chưa xác thực (chưa đăng nhập). 403: đã xác thực nhưng không có quyền."}'::jsonb, FALSE, 6, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '38c916c3d58cd718ac6bc10553ad0e6e78eeddc1cfc30c5502a61e6143f8d016', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (41, 'Mạng máy tính', 'CNTT205', 'Dễ', 'Mô hình OSI có bao nhiêu tầng?', '["A. 4","B. 5","C. 7","D. 9"]'::jsonb, 'C', 'OSI có 7 tầng.', NULL, TRUE, 32, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 'quiz', 1, 'active', 'public', 'ai', 0),
  (42, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'Tầng nào trong mô hình TCP/IP tương ứng với tầng Mạng của OSI?', '["A. Ứng dụng","B. Giao vận","C. Internet","D. Truy cập mạng"]'::jsonb, 'C', 'Tầng Internet chứa giao thức IP.', NULL, FALSE, 32, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 'quiz', 1, 'active', 'public', 'ai', 0),
  (43, 'Mạng máy tính', 'CNTT205', 'Nâng cao', 'Vì sao chia mạng thành nhiều tầng?', '["A. Để tăng tốc độ đường truyền vật lý","B. Để mỗi tầng làm một việc, dễ thay đổi một tầng mà không ảnh hưởng tầng khác","C. Để không cần địa chỉ IP","D. Để mã hóa toàn bộ dữ liệu"]'::jsonb, 'B', 'Phân tầng giúp tách biệt trách nhiệm.', NULL, FALSE, 14, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 'quiz', 1, 'active', 'public', 'ai', 0),
  (44, 'Mạng máy tính', 'CNTT205', 'Dễ', 'Mô hình TCP/IP', '[]'::jsonb, '', '', '{"front":"Mô hình TCP/IP","back":"4 tầng: Truy cập mạng, Internet, Giao vận, Ứng dụng."}'::jsonb, FALSE, 18, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (45, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'Mô hình TCP/IP là gì?', '[]'::jsonb, '', '', '{"front":"Mô hình TCP/IP là gì?","back":"4 tầng: Truy cập mạng, Internet, Giao vận, Ứng dụng."}'::jsonb, FALSE, 18, (CURRENT_DATE - 30 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'b4417cc65ad737237e2358ba93720d921a4f00ef15f2982d882a13cced8b7444', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (46, 'Mạng máy tính', 'CNTT205', 'Dễ', 'Địa chỉ IPv4 dài bao nhiêu bit?', '["A. 16","B. 32","C. 64","D. 128"]'::jsonb, 'B', 'IPv4 dài 32 bit, IPv6 dài 128 bit.', NULL, TRUE, 7, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 'quiz', 1, 'active', 'public', 'ai', 0),
  (47, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'Mặt nạ mạng con dùng để làm gì?', '["A. Mã hóa gói tin","B. Xác định phần mạng và phần máy của địa chỉ IP","C. Tăng băng thông","D. Đặt tên miền"]'::jsonb, 'B', 'Subnet mask tách network và host.', NULL, FALSE, 5, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 'quiz', 1, 'active', 'public', 'ai', 0),
  (48, 'Mạng máy tính', 'CNTT205', 'Nâng cao', 'Mạng 192.168.1.0/24 có bao nhiêu địa chỉ gán được cho máy?', '["A. 256","B. 255","C. 254","D. 128"]'::jsonb, 'C', '256 trừ địa chỉ mạng và địa chỉ quảng bá còn 254.', NULL, FALSE, 9, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 'quiz', 1, 'active', 'public', 'ai', 0),
  (49, 'Mạng máy tính', 'CNTT205', 'Dễ', 'Địa chỉ quảng bá', '[]'::jsonb, '', '', '{"front":"Địa chỉ quảng bá","back":"Địa chỉ cuối của mạng con, gửi tới mọi máy trong mạng; không gán cho máy."}'::jsonb, FALSE, 5, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (50, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'Địa chỉ quảng bá là gì?', '[]'::jsonb, '', '', '{"front":"Địa chỉ quảng bá là gì?","back":"Địa chỉ cuối của mạng con, gửi tới mọi máy trong mạng; không gán cho máy."}'::jsonb, FALSE, 5, (CURRENT_DATE - 29 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '78ee2f6edf9107f20589e7aa38f6a134c42641122dbc2f3802f1cc2d9b192151', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (51, 'Mạng máy tính', 'CNTT205', 'Dễ', 'Giao thức nào hướng kết nối và đảm bảo tin cậy?', '["A. UDP","B. TCP","C. IP","D. ARP"]'::jsonb, 'B', 'TCP có bắt tay ba bước và xác nhận.', NULL, TRUE, 31, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 'quiz', 1, 'active', 'public', 'ai', 0),
  (52, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'TCP thiết lập kết nối bằng cơ chế nào?', '["A. Bắt tay hai bước","B. Bắt tay ba bước","C. Gửi quảng bá","D. Không cần thiết lập"]'::jsonb, 'B', 'SYN, SYN-ACK, ACK.', NULL, FALSE, 10, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 'quiz', 1, 'active', 'public', 'ai', 0),
  (53, 'Mạng máy tính', 'CNTT205', 'Nâng cao', 'Ứng dụng gọi video trực tuyến thường chọn UDP vì sao?', '["A. Vì UDP mã hóa tốt hơn","B. Vì độ trễ thấp quan trọng hơn việc nhận đủ mọi gói","C. Vì UDP bắt buộc với video","D. Vì TCP không gửi được hình ảnh"]'::jsonb, 'B', 'Mất vài gói chấp nhận được, trễ thì không.', NULL, FALSE, 1, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 'quiz', 1, 'active', 'public', 'ai', 0),
  (54, 'Mạng máy tính', 'CNTT205', 'Dễ', 'TCP và UDP', '[]'::jsonb, '', '', '{"front":"TCP và UDP","back":"TCP: tin cậy, có thứ tự, chậm hơn. UDP: không kết nối, nhanh, có thể mất gói."}'::jsonb, FALSE, 16, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (55, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'TCP và UDP là gì?', '[]'::jsonb, '', '', '{"front":"TCP và UDP là gì?","back":"TCP: tin cậy, có thứ tự, chậm hơn. UDP: không kết nối, nhanh, có thể mất gói."}'::jsonb, FALSE, 16, (CURRENT_DATE - 28 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '06c8074d140cb21e11dc98241e7deb4c5368436b783984727ce1debcba7619db', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (56, 'Mạng máy tính', 'CNTT205', 'Dễ', 'Dịch vụ nào chuyển tên miền thành địa chỉ IP?', '["A. DHCP","B. DNS","C. FTP","D. SMTP"]'::jsonb, 'B', 'DNS là hệ thống phân giải tên miền.', NULL, TRUE, 9, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 'quiz', 1, 'active', 'public', 'ai', 0),
  (57, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'HTTPS mặc định dùng cổng nào?', '["A. 21","B. 80","C. 443","D. 8080"]'::jsonb, 'C', 'HTTP 80, HTTPS 443.', NULL, FALSE, 30, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 'quiz', 1, 'active', 'public', 'ai', 0),
  (58, 'Mạng máy tính', 'CNTT205', 'Nâng cao', 'Máy tính vào mạng Wi-Fi mới và tự có địa chỉ IP là nhờ giao thức nào?', '["A. DNS","B. DHCP","C. TLS","D. ICMP"]'::jsonb, 'B', 'DHCP cấp phát IP tự động.', NULL, FALSE, 38, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 'quiz', 1, 'active', 'public', 'ai', 0),
  (59, 'Mạng máy tính', 'CNTT205', 'Dễ', 'DHCP', '[]'::jsonb, '', '', '{"front":"DHCP","back":"Giao thức cấp địa chỉ IP, mặt nạ mạng, cổng mặc định cho máy khi vào mạng."}'::jsonb, FALSE, 16, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (60, 'Mạng máy tính', 'CNTT205', 'Căn bản', 'DHCP là gì?', '[]'::jsonb, '', '', '{"front":"DHCP là gì?","back":"Giao thức cấp địa chỉ IP, mặt nạ mạng, cổng mặc định cho máy khi vào mạng."}'::jsonb, FALSE, 16, (CURRENT_DATE - 27 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '3bdca71635362e981194d1a086b8bed7177f1f92c5e465553fd710c206bdd6c2', 'flashcard', 1, 'active', 'public', 'ai', 0),
  (61, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Câu lệnh nào dùng để xóa toàn bộ dữ liệu của bảng nhưng giữ cấu trúc?', '["A. TRUNCATE","B. DROP","C. ALTER","D. CREATE"]'::jsonb, 'A', 'DROP xóa cả bảng; TRUNCATE chỉ xóa dữ liệu.', NULL, TRUE, 55, (CURRENT_DATE - 100 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, 'quiz', 1, 'active', 'public', 'legacy', 0),
  (62, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Chuẩn 1NF yêu cầu điều gì?', '["A. Mỗi ô chứa một giá trị nguyên tố","B. Mỗi bảng có hai khóa chính","C. Không có khóa ngoại","D. Mọi cột kiểu số"]'::jsonb, 'A', 'Không có thuộc tính đa trị hay lặp nhóm.', NULL, TRUE, 0, (CURRENT_DATE - 100 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, 'quiz', 1, 'active', 'public', 'legacy', 0),
  (63, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Câu hỏi do giảng viên soạn tay: SQL là viết tắt của gì?', '["A. Structured Query Language","B. Simple Question List","C. System Quality Level","D. Sequential Query Logic"]'::jsonb, 'A', '', NULL, TRUE, 0, (CURRENT_DATE - 100 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', NULL, 'quiz', 1, 'active', 'public', 'legacy', 0),
  (64, 'Cơ sở dữ liệu', 'HTTT204', 'Dễ', 'Câu bị báo lỗi nhiều: Khóa chính có thể chứa NULL đúng không?', '["A. Đúng","B. Sai","C. Tùy hệ quản trị","D. Chỉ trong MySQL"]'::jsonb, 'A', 'Đáp án đang sai (đúng phải là B) nên bị đánh dấu nghi vấn.', NULL, FALSE, 0, (CURRENT_DATE - 100 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'fb09384235160e9e17a5b6fa9cf563e7ef967060f971452b40405809beee5695', 'quiz', 1, 'suspect', 'public', 'ai', 4),
  (65, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'COUNT(cột) khác COUNT(*) ở điểm nào?', '["A. COUNT(cột) bỏ qua giá trị NULL","B. COUNT(cột) đếm cả NULL","C. Hai hàm luôn cho cùng kết quả","D. COUNT(*) chỉ đếm dòng NULL"]'::jsonb, 'A', 'COUNT(*) đếm mọi dòng.', NULL, FALSE, 0, (CURRENT_DATE - 6 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'c72666756b9812a461eb1a21088b402dcc2d68b29b1e0989c4f6b8844d3c7f3f', 'quiz', 1, 'active', 'private', 'ai', 0),
  (66, 'Cơ sở dữ liệu', 'HTTT204', 'Nâng cao', 'Giao dịch có tính nguyên tử nghĩa là gì?', '["A. Hoặc tất cả câu lệnh thành công, hoặc không câu nào được ghi","B. Chạy nhanh như nguyên tử","C. Chỉ chạy một câu lệnh","D. Không cần khóa dữ liệu"]'::jsonb, 'A', 'Atomicity trong ACID.', NULL, FALSE, 0, (CURRENT_DATE - 6 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'c72666756b9812a461eb1a21088b402dcc2d68b29b1e0989c4f6b8844d3c7f3f', 'quiz', 1, 'active', 'private', 'ai', 0),
  (67, 'Cơ sở dữ liệu', 'HTTT204', 'Căn bản', 'Đoạn đã sửa nhẹ: Ưu điểm của DBMS là gì?', '["A. Giảm dư thừa và đảm bảo nhất quán","B. Tăng số bản sao","C. Không cần sao lưu","D. Không cần phân quyền"]'::jsonb, 'A', 'Câu được chuyển từ phiên bản cũ của đoạn (origin carried).', NULL, FALSE, 0, (CURRENT_DATE - 3 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', '5912538c3a5c2163dea93b8961e19a8bf173e35ce2e4f2ad342ea19633f1f5c2', 'quiz', 1, 'active', 'public', 'carried', 0);

-- exam_tests: đề trắc nghiệm, bộ thẻ, đề nháp chưa công bố (0 câu) (4 dòng)
INSERT INTO public.exam_tests (id, title, subject_name, subject_code, faculty_major, academic_year, semester, duration_minutes, pass_score, is_published, exam_type, created_at, total_questions) VALUES
  (1, 'Đề kiểm tra giữa kỳ Cơ sở dữ liệu', 'Cơ sở dữ liệu', 'HTTT204', 'Hệ Thống Thông Tin', 1, 3, 30, 5, TRUE, 'multiple_choice', (CURRENT_DATE - 14 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 11),
  (2, 'Luyện tập Lập trình Web - Chương 1-4', 'Lập trình Web', 'CNTT301', 'Công Nghệ Thông Tin', 2, 1, 20, 6, TRUE, 'multiple_choice', (CURRENT_DATE - 12 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 8),
  (3, 'Bộ thẻ ôn tập Mạng máy tính', 'Mạng máy tính', 'CNTT205', 'Hệ Thống Thông Tin', 2, 2, 15, 5, TRUE, 'flashcard', (CURRENT_DATE - 11 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 8),
  (4, 'Đề cuối kỳ CSDL (bản nháp, chưa công bố)', 'Cơ sở dữ liệu', 'HTTT204', 'Hệ Thống Thông Tin', 1, 3, 60, 5, FALSE, 'multiple_choice', (CURRENT_DATE - 1 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 0);

-- exam_test_items: câu hỏi trong đề (27 dòng)
INSERT INTO public.exam_test_items (id, exam_id, question_id, order_index) VALUES
  (1, 1, 1, 1),
  (2, 1, 2, 2),
  (3, 1, 3, 3),
  (4, 1, 6, 4),
  (5, 1, 7, 5),
  (6, 1, 8, 6),
  (7, 1, 11, 7),
  (8, 1, 12, 8),
  (9, 1, 13, 9),
  (10, 1, 16, 10),
  (11, 1, 61, 11),
  (12, 2, 21, 1),
  (13, 2, 22, 2),
  (14, 2, 23, 3),
  (15, 2, 26, 4),
  (16, 2, 27, 5),
  (17, 2, 28, 6),
  (18, 2, 31, 7),
  (19, 2, 32, 8),
  (20, 3, 44, 1),
  (21, 3, 45, 2),
  (22, 3, 49, 3),
  (23, 3, 50, 4),
  (24, 3, 54, 5),
  (25, 3, 55, 6),
  (26, 3, 59, 7),
  (27, 3, 60, 8);

-- quiz_answer_attempts: lịch sử làm bài theo năng lực từng SV, có lượt trả lời câu đã xóa (question_id NULL) (178 dòng)
INSERT INTO public.quiz_answer_attempts (id, user_id, question_id, subject, is_correct, selected_answer, created_at) VALUES
  (1, 5, 1, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 13 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 5, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 13 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 5, 2, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 12 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 5, 42, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 12 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 5, 3, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 12 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 5, 43, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 11 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 5, 6, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 11 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 5, 46, 'Mạng máy tính', FALSE, 'D', (CURRENT_DATE - 11 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 5, 7, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 10 + TIME '20:56')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, 5, 47, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 10 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, 5, 8, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 10 + TIME '20:10')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, 5, 48, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 9 + TIME '20:17')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, 5, 11, 'Cơ sở dữ liệu', FALSE, 'C', (CURRENT_DATE - 9 + TIME '20:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, 5, 51, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 9 + TIME '20:31')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, 5, 12, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 8 + TIME '20:38')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, 5, 52, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 8 + TIME '20:45')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, 5, 13, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 8 + TIME '20:52')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, 5, 53, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 7 + TIME '20:59')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (19, 5, 16, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 7 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (20, 5, 56, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 7 + TIME '20:13')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (21, 5, 17, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 6 + TIME '20:20')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (22, 5, 57, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:27')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (23, 5, 18, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 6 + TIME '20:34')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (24, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:41')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (25, 5, 61, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 5 + TIME '20:48')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (26, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:55')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (27, 5, 62, 'Cơ sở dữ liệu', FALSE, 'D', (CURRENT_DATE - 4 + TIME '20:02')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (28, 5, 58, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 4 + TIME '20:09')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (29, 5, 63, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 4 + TIME '20:16')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (30, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 3 + TIME '20:23')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (31, 5, 67, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 3 + TIME '20:30')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (32, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 3 + TIME '20:37')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (33, 5, 67, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 2 + TIME '20:44')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (34, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:51')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (35, 5, 67, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 2 + TIME '20:58')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (36, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:05')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (37, 5, 67, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 1 + TIME '20:12')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (38, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:19')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (39, 5, 67, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE + 0 + TIME '20:26')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (40, 5, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:33')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (41, 6, 1, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 6 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (42, 6, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (43, 6, 2, 'Cơ sở dữ liệu', FALSE, 'B', (CURRENT_DATE - 6 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (44, 6, 42, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 5 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (45, 6, 3, 'Cơ sở dữ liệu', FALSE, 'D', (CURRENT_DATE - 5 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (46, 6, 43, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (47, 6, 6, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (48, 6, 46, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (49, 6, 7, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 4 + TIME '20:56')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (50, 6, 47, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 3 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (51, 6, 8, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 3 + TIME '20:10')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (52, 6, 48, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 3 + TIME '20:17')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (53, 6, 11, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 2 + TIME '20:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (54, 6, 51, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:31')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (55, 6, 12, 'Cơ sở dữ liệu', FALSE, 'C', (CURRENT_DATE - 2 + TIME '20:38')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (56, 6, 52, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 1 + TIME '20:45')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (57, 6, 13, 'Cơ sở dữ liệu', FALSE, 'B', (CURRENT_DATE - 1 + TIME '20:52')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (58, 6, 53, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:59')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (59, 6, 16, 'Cơ sở dữ liệu', FALSE, 'C', (CURRENT_DATE + 0 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (60, 6, 56, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:13')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (61, 7, 1, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 6 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (62, 7, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (63, 7, 2, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 6 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (64, 7, 42, 'Mạng máy tính', FALSE, 'D', (CURRENT_DATE - 5 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (65, 7, 3, 'Cơ sở dữ liệu', FALSE, 'C', (CURRENT_DATE - 5 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (66, 7, 43, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 5 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (67, 7, 6, 'Cơ sở dữ liệu', FALSE, 'D', (CURRENT_DATE - 4 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (68, 7, 46, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (69, 7, 7, 'Cơ sở dữ liệu', FALSE, 'B', (CURRENT_DATE - 4 + TIME '20:56')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (70, 7, 47, 'Mạng máy tính', FALSE, 'D', (CURRENT_DATE - 3 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (71, 7, 8, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 3 + TIME '20:10')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (72, 7, 48, 'Mạng máy tính', FALSE, 'D', (CURRENT_DATE - 3 + TIME '20:17')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (73, 7, 11, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 2 + TIME '20:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (74, 7, 51, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:31')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (75, 7, 12, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:38')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (76, 7, 52, 'Mạng máy tính', FALSE, 'A', (CURRENT_DATE - 1 + TIME '20:45')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (77, 7, 13, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 1 + TIME '20:52')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (78, 7, 53, 'Mạng máy tính', FALSE, 'A', (CURRENT_DATE - 1 + TIME '20:59')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (79, 7, 16, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (80, 7, 56, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE + 0 + TIME '20:13')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (81, 8, 1, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 6 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (82, 8, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (83, 8, 2, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (84, 8, 42, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 5 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (85, 8, 3, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (86, 8, 43, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (87, 8, 6, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (88, 8, 46, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (89, 8, 7, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 4 + TIME '20:56')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (90, 8, 47, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 3 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (91, 8, 8, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 3 + TIME '20:10')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (92, 8, 48, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 3 + TIME '20:17')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (93, 8, 11, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (94, 8, 51, 'Mạng máy tính', FALSE, 'D', (CURRENT_DATE - 2 + TIME '20:31')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (95, 8, 12, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:38')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (96, 8, 52, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:45')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (97, 8, 13, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 1 + TIME '20:52')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (98, 8, 53, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:59')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (99, 8, 16, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (100, 8, 56, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE + 0 + TIME '20:13')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (101, 9, 21, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 13 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (102, 9, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 13 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (103, 9, 22, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 12 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (104, 9, 42, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 12 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (105, 9, 23, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 12 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (106, 9, 43, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 11 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (107, 9, 26, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 11 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (108, 9, 46, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 11 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (109, 9, 27, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 10 + TIME '20:56')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (110, 9, 47, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 10 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (111, 9, 28, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 10 + TIME '20:10')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (112, 9, 48, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 9 + TIME '20:17')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (113, 9, 31, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 9 + TIME '20:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (114, 9, 51, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 9 + TIME '20:31')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (115, 9, 32, 'Lập trình Web', TRUE, 'A', (CURRENT_DATE - 8 + TIME '20:38')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (116, 9, 52, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 8 + TIME '20:45')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (117, 9, 33, 'Lập trình Web', FALSE, 'D', (CURRENT_DATE - 8 + TIME '20:52')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (118, 9, 53, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 7 + TIME '20:59')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (119, 9, 36, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 7 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (120, 9, 56, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 7 + TIME '20:13')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (121, 9, 37, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:20')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (122, 9, 57, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:27')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (123, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:34')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (124, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:41')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (125, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 5 + TIME '20:48')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (126, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:55')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (127, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 4 + TIME '20:02')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (128, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:09')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (129, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 4 + TIME '20:16')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (130, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 3 + TIME '20:23')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (131, 9, 38, 'Lập trình Web', FALSE, 'B', (CURRENT_DATE - 3 + TIME '20:30')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (132, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 3 + TIME '20:37')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (133, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 2 + TIME '20:44')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (134, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:51')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (135, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 2 + TIME '20:58')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (136, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:05')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (137, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 1 + TIME '20:12')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (138, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:19')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (139, 9, 38, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE + 0 + TIME '20:26')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (140, 9, 58, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:33')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (141, 10, 21, 'Lập trình Web', FALSE, 'C', (CURRENT_DATE - 2 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (142, 10, 41, 'Mạng máy tính', FALSE, 'A', (CURRENT_DATE - 2 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (143, 10, 22, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (144, 10, 42, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 1 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (145, 10, 23, 'Lập trình Web', TRUE, 'C', (CURRENT_DATE - 1 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (146, 10, 43, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (147, 10, 26, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (148, 10, 46, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (149, 16, 1, 'Cơ sở dữ liệu', FALSE, 'D', (CURRENT_DATE - 6 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (150, 16, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 6 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (151, 16, 2, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 6 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (152, 16, 42, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 5 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (153, 16, 3, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 5 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (154, 16, 43, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 5 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (155, 16, 6, 'Cơ sở dữ liệu', FALSE, 'A', (CURRENT_DATE - 4 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (156, 16, 46, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 4 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (157, 16, 7, 'Cơ sở dữ liệu', FALSE, 'B', (CURRENT_DATE - 4 + TIME '20:56')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (158, 16, 47, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 3 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (159, 16, 8, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 3 + TIME '20:10')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (160, 16, 48, 'Mạng máy tính', FALSE, 'B', (CURRENT_DATE - 3 + TIME '20:17')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (161, 16, 11, 'Cơ sở dữ liệu', FALSE, 'C', (CURRENT_DATE - 2 + TIME '20:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (162, 16, 51, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:31')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (163, 16, 12, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:38')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (164, 16, 52, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE - 1 + TIME '20:45')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (165, 16, 13, 'Cơ sở dữ liệu', TRUE, 'C', (CURRENT_DATE - 1 + TIME '20:52')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (166, 16, 53, 'Mạng máy tính', FALSE, 'C', (CURRENT_DATE - 1 + TIME '20:59')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (167, 16, 16, 'Cơ sở dữ liệu', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (168, 16, 56, 'Mạng máy tính', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:13')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (169, 17, 21, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE - 2 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (170, 17, 41, 'Mạng máy tính', TRUE, 'C', (CURRENT_DATE - 2 + TIME '20:07')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (171, 17, 22, 'Lập trình Web', FALSE, 'A', (CURRENT_DATE - 2 + TIME '20:14')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (172, 17, 42, 'Mạng máy tính', FALSE, 'B', (CURRENT_DATE - 1 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (173, 17, 23, 'Lập trình Web', FALSE, 'B', (CURRENT_DATE - 1 + TIME '20:28')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (174, 17, 43, 'Mạng máy tính', FALSE, 'D', (CURRENT_DATE - 1 + TIME '20:35')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (175, 17, 26, 'Lập trình Web', TRUE, 'B', (CURRENT_DATE + 0 + TIME '20:42')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (176, 17, 46, 'Mạng máy tính', FALSE, 'A', (CURRENT_DATE + 0 + TIME '20:49')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (177, 6, NULL, 'Cơ sở dữ liệu', FALSE, 'C', (CURRENT_DATE - 30 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (178, 5, 65, 'Cơ sở dữ liệu', TRUE, 'A', (CURRENT_DATE - 1 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- ai_tasks: bài hằng ngày, bài đã lưu, bài ẩn, đang tạo, bị lỗi (7 dòng)
INSERT INTO public.ai_tasks (id, user_id, feature_id, content_hash, doc_name, status, config, result_data, error_message, is_saved, hidden_in_history, is_daily, daily_date, created_at, source) VALUES
  ('daily_quiz_test_s1_today', 5, 'quiz', NULL, '[Hôm nay] Cơ sở dữ liệu', 'done', '{"difficulty":"Căn bản"}'::jsonb, '[{"id":"q6","question":"Trong mô hình ER, thuộc tính xác định duy nhất một thực thể gọi là gì?","options":["A. Thuộc tính đa trị","B. Khóa","C. Thuộc tính dẫn xuất","D. Liên kết"],"answer":"B","explain":"Khóa giúp phân biệt các thực thể với nhau.","difficulty":"Dễ"},{"id":"q7","question":"Liên kết giữa Sinh viên và Môn học (một SV học nhiều môn, một môn có nhiều SV) có bản số nào?","options":["A. 1-1","B. 1-N","C. N-N","D. Không có liên kết"],"answer":"C","explain":"Hai chiều đều \"nhiều\" nên là N-N.","difficulty":"Căn bản"},{"id":"q8","question":"Khi chuyển liên kết N-N sang mô hình quan hệ, cách làm đúng là gì?","options":["A. Gộp hai thực thể thành một bảng","B. Thêm khóa ngoại vào một trong hai bảng","C. Tạo bảng trung gian chứa khóa của cả hai bên","D. Bỏ liên kết đi"],"answer":"C","explain":"Bảng trung gian (ví dụ: dang_ky) giữ cặp khóa của hai thực thể.","difficulty":"Nâng cao"},{"id":"q11","question":"Khóa chính của một bảng phải thỏa điều kiện nào?","options":["A. Được phép rỗng","B. Không rỗng và không trùng","C. Luôn là kiểu chuỗi","D. Phải có ít nhất hai cột"],"answer":"B","explain":"Khóa chính bắt buộc NOT NULL và UNIQUE.","difficulty":"Dễ"},{"id":"q12","question":"Khóa ngoại dùng để đảm bảo loại ràng buộc nào?","options":["A. Toàn vẹn miền giá trị","B. Toàn vẹn tham chiếu","C. Ràng buộc định dạng ngày","D. Ràng buộc mật khẩu"],"answer":"B","explain":"Khóa ngoại phải trỏ tới một dòng có thật ở bảng cha.","difficulty":"Căn bản"}]'::jsonb, NULL, FALSE, FALSE, TRUE, CURRENT_DATE, (CURRENT_DATE + 0 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Bài giảng Cơ sở dữ liệu - Chương 1-4 · đoạn 2/4'),
  ('daily_flash_test_s1_today', 5, 'flashcard', NULL, '[Thuật ngữ] Cơ sở dữ liệu', 'done', '{"difficulty":"Căn bản"}'::jsonb, '[{"front":"DBMS","back":"Database Management System: phần mềm định nghĩa, tạo lập, cập nhật và truy vấn cơ sở dữ liệu."},{"front":"DBMS là gì?","back":"Database Management System: phần mềm định nghĩa, tạo lập, cập nhật và truy vấn cơ sở dữ liệu."},{"front":"Bản số liên kết","back":"Số thực thể tối đa tham gia mỗi bên của liên kết: 1-1, 1-N, N-N."},{"front":"Bản số liên kết là gì?","back":"Số thực thể tối đa tham gia mỗi bên của liên kết: 1-1, 1-N, N-N."},{"front":"ON DELETE CASCADE","back":"Khi xóa dòng cha thì các dòng con tham chiếu tới nó cũng bị xóa theo."},{"front":"ON DELETE CASCADE là gì?","back":"Khi xóa dòng cha thì các dòng con tham chiếu tới nó cũng bị xóa theo."},{"front":"LEFT JOIN","back":"Giữ mọi dòng của bảng bên trái; cột của bảng bên phải là NULL nếu không khớp."},{"front":"LEFT JOIN là gì?","back":"Giữ mọi dòng của bảng bên trái; cột của bảng bên phải là NULL nếu không khớp."}]'::jsonb, NULL, FALSE, FALSE, TRUE, CURRENT_DATE, (CURRENT_DATE + 0 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Bài giảng Cơ sở dữ liệu - Chương 1-4'),
  ('task_test_s1_saved', 5, 'quiz', '11f6d89b626be0d0657ee43af30888ec6b9474a94498699d36358c17bdb394d7', 'Ghi chú SQL của Bảo.txt', 'done', '{"difficulty":"Nâng cao","count":2}'::jsonb, '[{"id":"q65","question":"COUNT(cột) khác COUNT(*) ở điểm nào?","options":["A. COUNT(cột) bỏ qua giá trị NULL","B. COUNT(cột) đếm cả NULL","C. Hai hàm luôn cho cùng kết quả","D. COUNT(*) chỉ đếm dòng NULL"],"answer":"A","explain":"COUNT(*) đếm mọi dòng.","difficulty":"Căn bản"},{"id":"q66","question":"Giao dịch có tính nguyên tử nghĩa là gì?","options":["A. Hoặc tất cả câu lệnh thành công, hoặc không câu nào được ghi","B. Chạy nhanh như nguyên tử","C. Chỉ chạy một câu lệnh","D. Không cần khóa dữ liệu"],"answer":"A","explain":"Atomicity trong ACID.","difficulty":"Nâng cao"}]'::jsonb, NULL, TRUE, FALSE, FALSE, NULL, (CURRENT_DATE - 6 + TIME '21:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Ghi chú SQL của Bảo.txt'),
  ('task_test_s1_hidden', 5, 'summary', '69d44df5bf84a6875bfce40752041c2a2087901ca8b85b4f4a06b1f2da0aafa8', 'Tóm tắt Mạng máy tính', 'done', '{}'::jsonb, '{"summary":"OSI 7 tầng, TCP/IP 4 tầng; TCP tin cậy, UDP nhanh."}'::jsonb, NULL, FALSE, TRUE, FALSE, NULL, (CURRENT_DATE - 10 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Kiến thức chung AI'),
  ('task_test_s5_loading', 9, 'quiz', '415472fe12bab8a30545b432f93d7beeff843e6fc2bf6aa1141d15b0043309a6', 'Tóm tắt AI - Lập trình Web', 'loading', '{"difficulty":"Dễ"}'::jsonb, NULL, NULL, FALSE, FALSE, FALSE, NULL, NOW() - INTERVAL '2 minutes', 'Tóm tắt AI - Lập trình Web'),
  ('task_test_s2_error', 6, 'flashcard', '7b5b903278ddb3bb039174f6cfe7101a4acf040707ca4f853334919e6dddaded', 'Đề cương rỗng.docx', 'error', '{}'::jsonb, NULL, 'Tài liệu không có nội dung để tạo câu hỏi', FALSE, FALSE, FALSE, NULL, (CURRENT_DATE - 2 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Đề cương rỗng.docx'),
  ('daily_quiz_test_s5_yesterday', 9, 'quiz', NULL, '[Hôm nay] Lập trình Web', 'done', '{"difficulty":"Nâng cao"}'::jsonb, '[{"id":"q31","question":"Từ khóa nào khai báo biến không thể gán lại giá trị?","options":["A. var","B. let","C. const","D. static"],"answer":"C","explain":"const không cho gán lại tham chiếu.","difficulty":"Dễ"},{"id":"q32","question":"Phương thức nào dùng để gắn hàm xử lý sự kiện click?","options":["A. addEventListener","B. getElementById","C. querySelectorAll","D. appendChild"],"answer":"A","explain":"addEventListener(\"click\", handler).","difficulty":"Căn bản"},{"id":"q33","question":"Từ khóa await chỉ dùng được ở đâu (ngoài module cấp cao nhất)?","options":["A. Trong hàm khai báo async","B. Trong mọi vòng lặp for","C. Trong thẻ <style>","D. Trong câu lệnh switch"],"answer":"A","explain":"await phải nằm trong hàm async.","difficulty":"Nâng cao"},{"id":"q36","question":"Phương thức HTTP nào thường dùng để tạo mới dữ liệu?","options":["A. GET","B. POST","C. DELETE","D. HEAD"],"answer":"B","explain":"POST gửi dữ liệu để tạo mới.","difficulty":"Dễ"},{"id":"q37","question":"Mã trạng thái 403 nghĩa là gì?","options":["A. Không tìm thấy","B. Lỗi máy chủ","C. Đã đăng nhập nhưng không có quyền","D. Thành công"],"answer":"C","explain":"401 là chưa đăng nhập, 403 là không đủ quyền.","difficulty":"Căn bản"}]'::jsonb, NULL, FALSE, FALSE, TRUE, CURRENT_DATE - 1, (CURRENT_DATE - 1 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh', 'Giáo trình Lập trình Web căn bản · đoạn 3/4');

-- ai_token_logs: token AI theo ngày; S5 đã dùng 14.200/15.000 token hôm nay (để thử chặn hạn mức) (19 dòng)
INSERT INTO public.ai_token_logs (id, user_id, feature_type, prompt_tokens, completion_tokens, total_tokens, cost_usd, created_at) VALUES
  (1, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE - 6 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE - 6 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE - 5 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE - 5 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE - 4 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE - 4 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE - 3 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE - 3 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE - 2 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (10, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE - 2 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (11, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE - 1 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (12, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE - 1 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (13, 5, 'bank_quiz', 2400, 1600, 4000, 0.00066, (CURRENT_DATE + 0 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (14, 5, 'bank_flashcard', 1200, 500, 1700, 0.00024, (CURRENT_DATE + 0 + TIME '07:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (15, 5, 'chat', 800, 400, 1200, 0.00018, (CURRENT_DATE + 0 + TIME '15:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (16, 9, 'quiz', 9000, 5200, 14200, 0.002235, (CURRENT_DATE + 0 + TIME '09:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (17, 6, 'summary', 3000, 700, 3700, 0.000435, (CURRENT_DATE - 2 + TIME '16:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (18, 1, 'test_api', 50, 10, 60, 0.000007, (CURRENT_DATE + 0 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (19, 2, 'bank_quiz', 5200, 3100, 8300, 0.00132, (CURRENT_DATE - 1 + TIME '10:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- system_ai_settings: cấu hình AI (1 dòng) (1 dòng)
INSERT INTO public.system_ai_settings (id, daily_token_limit_per_user, max_questions_per_gen, enable_ai_global, cache_ttl_hours, updated_at) VALUES
  (1, 15000, 5, TRUE, 24, (CURRENT_DATE - 20 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- community_messages: trả lời tin nhắn, tin của AI, tin thu hồi, tin có ảnh, nhiều nhóm chat (9 dòng)
INSERT INTO public.community_messages (id, user_id, category, content, image_url, is_ai, reply_to, is_recalled, created_at) VALUES
  (1, 5, 'all', 'Mọi người ơi, có ai có đề cương ôn thi giữa kỳ CSDL không?', NULL, FALSE, NULL, FALSE, (CURRENT_DATE - 2 + TIME '20:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 6, 'all', 'Mình có nè, chiều nay mình gửi vào nhóm nhé.', NULL, FALSE, '{"id":1,"userName":"Phạm Gia Bảo","textSnippet":"Mọi người ơi, có ai có đề cương ôn thi giữa kỳ CSDL không?","imageUrl":null}'::jsonb, FALSE, (CURRENT_DATE - 2 + TIME '20:03')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 9, 'Lập trình Web', 'Có ai học nhóm Lập trình Web tối nay không?', NULL, FALSE, NULL, FALSE, (CURRENT_DATE - 1 + TIME '20:06')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 9, 'Lập trình Web', '@TUNA giải thích giúp mình mã 401 và 403 khác nhau thế nào?', NULL, FALSE, NULL, FALSE, (CURRENT_DATE - 1 + TIME '21:09')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 9, 'Lập trình Web', '401 nghĩa là bạn chưa đăng nhập; 403 nghĩa là đã đăng nhập nhưng không có quyền với tài nguyên đó.', NULL, TRUE, NULL, FALSE, (CURRENT_DATE - 1 + TIME '21:12')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, 7, 'all', 'Tin nhắn này đã bị thu hồi', NULL, FALSE, NULL, TRUE, (CURRENT_DATE - 1 + TIME '20:15')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (7, 5, 'all', 'Sơ đồ ER buổi hôm nay', 'https://example.com/tuna-test/er-diagram.png', FALSE, NULL, FALSE, (CURRENT_DATE + 0 + TIME '09:18')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (8, 14, 'all', 'Tin nhắn trước khi bị khóa chat', NULL, FALSE, NULL, FALSE, (CURRENT_DATE - 4 + TIME '20:21')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (9, 16, 'all', 'Tin nhắn gửi ẩn danh (nội dung thử nghiệm)', NULL, FALSE, NULL, FALSE, (CURRENT_DATE + 0 + TIME '10:24')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- admin_audit_logs: thao tác quản trị, có dòng mà người thao tác đã bị xóa (6 dòng)
INSERT INTO public.admin_audit_logs (id, actor_id, actor_name, actor_role, action, target, details, created_at) VALUES
  (1, 1, 'Quản trị hệ thống', 'super_admin', 'APPROVE_USER', 'user:5', 'Duyệt hồ sơ sinh viên 2300000001', (CURRENT_DATE - 100 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (2, 1, 'Quản trị hệ thống', 'super_admin', 'REJECT_USER', 'user:13', 'Lớp DH23ABC99 không tồn tại trong dữ liệu đào tạo', (CURRENT_DATE - 50 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (3, 2, 'ThS. Trần Minh Khoa', 'teacher', 'LOCK_CHAT', 'user:14', 'Khóa chat 3 ngày: spam', (CURRENT_DATE + 0 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (4, 2, 'ThS. Trần Minh Khoa', 'teacher', 'RECALL_MESSAGE', 'message:6', 'Thu hồi tin nhắn vi phạm', (CURRENT_DATE - 1 + TIME '22:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (5, 3, 'TS. Lê Thu Hà', 'teacher', 'CREATE_LIBRARY', 'library:2', 'Đăng học liệu Lập trình Web', (CURRENT_DATE - 38 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'),
  (6, NULL, 'Tài khoản đã xóa', 'teacher', 'DELETE_SCHEDULE', 'schedule:999', 'Nhật ký còn lại sau khi người thao tác bị xóa (actor_id NULL)', (CURRENT_DATE - 200 + TIME '08:00')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh');

-- Đặt lại bộ đếm id để bản ghi tạo mới từ app không trùng id
SELECT setval(pg_get_serial_sequence('public.academic_cohorts', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.academic_cohorts));
SELECT setval(pg_get_serial_sequence('public.admin_audit_logs', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.admin_audit_logs));
SELECT setval(pg_get_serial_sequence('public.admin_library_resources', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.admin_library_resources));
SELECT setval(pg_get_serial_sequence('public.ai_token_logs', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.ai_token_logs));
SELECT setval(pg_get_serial_sequence('public.community_messages', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.community_messages));
SELECT setval(pg_get_serial_sequence('public.curriculum_plans', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.curriculum_plans));
SELECT setval(pg_get_serial_sequence('public.exam_test_items', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.exam_test_items));
SELECT setval(pg_get_serial_sequence('public.exam_tests', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.exam_tests));
SELECT setval(pg_get_serial_sequence('public.faculty_majors', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.faculty_majors));
SELECT setval(pg_get_serial_sequence('public.learning_timelines', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.learning_timelines));
SELECT setval(pg_get_serial_sequence('public.questions', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.questions));
SELECT setval(pg_get_serial_sequence('public.quiz_answer_attempts', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.quiz_answer_attempts));
SELECT setval(pg_get_serial_sequence('public.schedules', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.schedules));
SELECT setval(pg_get_serial_sequence('public.streak_logs', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.streak_logs));
SELECT setval(pg_get_serial_sequence('public.student_course_grades', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.student_course_grades));
SELECT setval(pg_get_serial_sequence('public.system_ai_settings', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.system_ai_settings));
SELECT setval(pg_get_serial_sequence('public.users', 'id'), (SELECT COALESCE(MAX(id), 1) FROM public.users));

COMMIT;
