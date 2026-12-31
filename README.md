# TUNA — Trợ lý học tập

Hệ thống gồm 4 thành phần:

| Thư mục | Mô tả |
|---|---|
| `tuna_server/` | Backend Express + PostgreSQL + Socket.IO (API, xác thực, AI Gemini) |
| `tuna_admin/` | Trang quản trị (React + Vite) |
| `tuna_zalo/` | Zalo Mini App cho sinh viên |
| `tuna_python/` | Microservice Flask xếp lịch tự học (thuật toán Smooth Weighted Round Robin) |

## Cài đặt nhanh

1. Sao chép `tuna_server/.env.example` thành `tuna_server/.env` rồi điền giá trị. **`JWT_SECRET` là bắt buộc**: thiếu biến này thì server không khởi động.
2. Cài đặt và chạy backend: `cd tuna_server && npm install && npm start`
3. Với `tuna_admin` và `tuna_zalo`, có thể khai báo địa chỉ backend qua `VITE_API_URL` / `VITE_API_BASE` (xem `.env.example` của từng thư mục).

> ⚠️ Không commit file `.env`. Mọi khóa từng nằm trong lịch sử git cần được coi là đã lộ và phải xoay vòng (đổi mới).

---

## Changelog / Lịch sử bảo trì & cải tiến

### [01/01/2027 +07:00] Bớt việc duyệt cho Admin: tự duyệt học ghép, duyệt sinh viên một lượt (DTC1)

| Việc | Thay đổi | Nơi áp dụng |
|---|---|---|
| Môn học ghép | Không trùng giờ thì **tự duyệt**, lịch của sinh viên đổi ngay. Trùng giờ thì vẫn chờ Admin. Môn Admin từng từ chối hoặc gỡ thì gửi lại phải chờ duyệt. Admin thấy nhãn "Hệ thống tự duyệt" và gỡ được | `routes/courses.routes.js`, `StudentCourses.jsx`, `tuna_zalo/.../CourseRequests.jsx` |
| Sinh viên chờ duyệt | Nút **Duyệt tất cả** cho hồ sơ đủ họ tên, MSSV, lớp, khóa và khớp lớp, ngành; áp dụng theo bộ lọc đang chọn. Hồ sơ có cảnh báo, thiếu thông tin, bị từ chối hoặc xin sửa vẫn để Admin xem từng người | `utils/pendingStudents.js` (mới), `routes/users.routes.js` (`POST /users/verify-all`), `ManageUsers.jsx` |
| Cảnh báo lớp, ngành | Chuyển quy tắc từ trình duyệt về máy chủ, `GET /users/pending` trả `warnings` và `ready` | `utils/pendingStudents.js`, `ManageUsers.jsx` |

Không cần chạy SQL. Đưa máy chủ lên trước, rồi admin và web.
Test: 415/415 (thêm TC-GH14–17 trong `qa.study.js`, TC-DT01–05 trong `qa.students.js`; TC-GH08, TC-GH10 đổi theo quy tắc mới), smoke dữ liệu mẫu 55/55; đã mở thử hai phía trên khổ điện thoại, trang quản trị thêm khổ máy tính.

### [01/01/2027 +07:00] Quét lại ảnh thời khóa biểu không còn lưu trùng (TKB-TRUNG1)

Hai buổi được coi là một khi **cùng môn, cùng ngày, chồng tiết và cùng loại** (học hoặc thi).

| Chỗ sửa | Thay đổi | Nơi áp dụng |
|---|---|---|
| Quét ảnh | Gộp buổi trùng giữa các ảnh chụp chồng nhau, kể cả khi AI đọc khác hoa thường hoặc lệch một tiết | `routes/schedules.routes.js` (`/ocr-parse`) |
| Lưu | Bỏ qua buổi đã có và báo số buổi đã thêm, đã bỏ qua. Bấm lưu nhiều lần cùng lúc chỉ lưu một lượt | `/bulk-import` |
| Quét lại khi đổi phòng, giảng viên | Cập nhật buổi cũ, không thêm buổi mới; ảnh không đọc được thì giữ thông tin cũ | `/bulk-import` |
| Lịch đã trùng từ trước | Chỉ hiện bản mới nhất; xóa buổi đó thì các bản trùng bị xóa theo | `/student-schedule`, `DELETE /schedules/:id` |

Chỉ sửa máy chủ, không cần SQL, không đổi web. Lịch của trường không bị đụng tới.
Test: 406/406 (thêm TC-QA01–10 trong `tests/qa.scan.js`), smoke dữ liệu mẫu 55/55. Chưa thử với ảnh thật qua AI thật.

### [01/01/2027 +07:00] Sinh viên đã duyệt gửi yêu cầu sửa hồ sơ, Admin duyệt thì mới đổi (HS1)

| Tình huống | Thay đổi | Nơi áp dụng |
|---|---|---|
| Sinh viên đã duyệt sửa họ tên, MSSV, lớp, ngành, khóa | Chỉ tạo **yêu cầu sửa**. Hồ sơ giữ nguyên, vẫn Đã duyệt và vẫn xem được lịch lớp. Trang Thông tin hiện nội dung đang xin, có nút Hủy yêu cầu. Không đổi gì thì không tạo yêu cầu | `utils/profileRequest.js` (mới), `routes/users.routes.js`, `routes/student.routes.js`, `pages/index/ProfileSection.jsx` |
| Admin xử lý | Tab **Chờ duyệt** hiện cũ → mới, có nút Duyệt và Từ chối. MSSV được kiểm tra trùng lại lúc duyệt. Sinh viên vừa gửi lại thì Admin phải xem bản mới. Sinh viên đang mở app nhận kết quả ngay | `routes/users.routes.js`, `ManageUsers.jsx`, `AdminLayout.jsx`, `routes/admin.routes.js`, `sockets/chat.socket.js` |
| Admin tự sửa hồ sơ | Có hiệu lực ngay, không phải duyệt lại. Riêng khi xóa MSSV thì sinh viên về Chờ duyệt để khai lại | `routes/users.routes.js`, `ManageUsers.jsx` |
| Sinh viên chưa duyệt | Như cũ: sửa thẳng rồi chờ duyệt | |

Cột `users.profile_request` tự thêm khi máy chủ khởi động, không cần chạy SQL. Đưa máy chủ lên trước, rồi admin và web.
Test: 396/396 (thêm TC-HS01–12 trong `qa.students.js`; TC-LG06, TC-KH06 đổi theo quy tắc mới), smoke dữ liệu mẫu 55/55; đã mở thử cả hai phía trên khổ điện thoại, trang quản trị thêm khổ máy tính.

### [01/01/2027 +07:00] Thư viện bên app sinh viên khớp với trang quản trị (LIB-SYNC1)

| Chỗ sửa | Thay đổi | Nơi áp dụng |
|---|---|---|
| Video ở tab Tài liệu | Mục "Video bài giảng" hiện lại video admin đã đăng, video của môn đang học đứng trước | `tuna_zalo/src/pages/index/DocsSection.jsx` |
| Môn của tôi | Lấy ngành theo hồ sơ sinh viên, không mặc định Hệ thống thông tin; chỉ lọc năm và kỳ khi đã làm khảo sát | `components/LibraryModal.jsx`, `pages/index/HomeSection.jsx`, `pages/index/index.jsx` |
| Tải về | Không lấy được file thì báo lỗi, không thêm mục rỗng vào Tài liệu | `components/LibraryModal.jsx` |
| Bộ lọc | Thêm Học kỳ 4 như bên quản trị | `components/LibraryModal.jsx` |
| Mất mạng, máy chủ lỗi | Báo "Chưa tải được thư viện" kèm nút Thử lại; đã có danh sách từ trước thì vẫn giữ | `components/LibraryModal.jsx` |

Chỉ sửa web sinh viên, không đổi máy chủ, không cần SQL. Test: 384/384, đã thử giao diện trên máy tính và điện thoại.

### [01/01/2027 +07:00] Nhập danh sách sinh viên một lượt; chưa duyệt vẫn xem được lịch tự thêm (DS1, LCN1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| DS1 | Trang **Sinh viên** có nút **Nhập danh sách**: chọn lớp, dán từ Excel hoặc chọn file, xem trước từng dòng rồi lưu một lần. Người có trong danh sách đăng nhập Google đúng email là xem được lịch lớp, không phải chờ duyệt. Người đang chờ duyệt có trong danh sách thì được duyệt luôn; người đã duyệt ở lớp khác giữ nguyên. Người chưa vào lần nào có nhãn "Chưa đăng nhập" và không tính vào báo cáo học tập | `tuna_server/utils/studentImport.js` (mới), `routes/users.routes.js`, `routes/reports.routes.js`, `routes/auth.routes.js`, `sockets/chat.socket.js`, `tuna_admin/src/admin/components/ImportStudentsModal.jsx` (mới), `ManageUsers.jsx` |
| LCN1 | Hồ sơ chờ duyệt hoặc bị từ chối vẫn xem được lịch tự thêm, tự quét ở Thời khóa biểu và Trang chủ, không thấy buổi nào của trường. Duyệt xong lịch lớp hiện ngay; buổi tự quét trùng buổi của trường (cùng môn, cùng ngày, chồng tiết) được ẩn, không xóa | `routes/schedules.routes.js`, `tuna_zalo/src/components/ScheduleModal.jsx`, `StudentAlerts.jsx`, `pages/index/ProfileSection.jsx` |

Không cần chạy SQL, không thêm thư viện. Chỉ nhận email đúng đuôi email sinh viên đã khai của trường, mỗi lần tối đa 1.000 dòng.
Test: 384/384 (thêm TC-DS01–14, TC-LCN01–03 trong `qa.students.js`), smoke dữ liệu mẫu 55/55; đã mở thử giao diện trên máy tính và điện thoại.

### [31/12/2026 +07:00] Trang chủ gọn hơn: gộp tin nghỉ học và lịch thi vào thẻ Lộ trình hôm nay (UI-HOME1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UI-HOME1 | Bỏ hai thẻ rời "Nghỉ học" và "Sắp thi". Mỗi tin thành một dòng ở cuối thẻ **Lộ trình hôm nay**, tối đa 2 dòng, còn lại ghi "+n tin"; bấm vào mở Thời khóa biểu. Giờ và phòng thi chỉ hiện khi thi hôm nay hoặc ngày mai | `tuna_zalo/src/pages/index/HomeSection.jsx` |

Không đổi máy chủ, không cần SQL. Đã thử ở 375px và 1280px: không có tin, một tin, hai loại tin, nhiều tin, tên môn dài, thi sát ngày.

### [31/12/2026 +07:00] App sinh viên: làm đề có đếm giờ, Sắp thi, Tiến độ, nhắc theo giờ, xem lịch khi mất mạng (APP1, NHAC1, TD1, OFF1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| APP1 | **Làm đề trong Thư viện**: bấm Làm bài là vào làm ngay, có đồng hồ, một nút **Nộp bài (x/y câu)**, hết giờ tự nộp, hiện điểm kèm đáp án và giải thích, lưu kết quả; chỉ hỏi lại khi còn câu trống hoặc thoát dở. **Sắp thi** trên Trang chủ (14 ngày tới, tối đa 3 môn). Nút xóa lịch chỉ hiện ở lịch tự thêm. Tin "Học liệu mới" chỉ báo học liệu đúng ngành hoặc môn đang học | Web: `components/ExamPlayer.jsx` (mới), `LibraryModal.jsx`, `ScheduleModal.jsx`, `HomeSection.jsx`, `services/aiService.js`. Máy chủ: `routes/schedules.routes.js`, `routes/library.routes.js`, `routes/student.routes.js`, `rules/facts.js`, `utils/subjectScope.js` |
| NHAC1 | **Nhắc tự động**: tối trước ngày thi (18h–22h, bù vào sáng hôm thi nếu lỡ), nhắc giữ chuỗi học (20h–22h). Quản trị đổi ngày, tiết, phòng thì sinh viên của buổi đó nhận tin | Máy chủ: `utils/reminders.js` (mới), `routes/schedules.routes.js`, `utils/push.js`, `config/db.js`, `server.js`, `scripts/b5_nhac_lich_doi_lich.sql` (mới). Web: `StudentAlerts.jsx`, `PushPrompt.jsx` |
| TD1 | Trang **Tiến độ của tôi**: tỉ lệ đúng từng môn trong 30 ngày, môn cần ôn đứng đầu, một nút Làm bài hôm nay. Mở từ Thông tin hoặc Chức năng > Tất cả | `GET /student/progress` (`routes/student.routes.js`), `rules/studyRules.js`; `components/ProgressModal.jsx` (mới), `ProfileSection.jsx`, `index.jsx` |
| OFF1 | **Mất mạng vẫn mở được TUNA** và xem thời khóa biểu đã lưu trong máy, có dòng báo đang xem lịch đã lưu. Máy chủ lỗi không còn làm lịch hiện trống | `public-web/sw.js`, `services/offline.js` (mới), `main.jsx`, `ScheduleModal.jsx` |

**Triển khai (đúng thứ tự):** (1) sao lưu CSDL; (2) trong Supabase chạy `b1` và `b4` nếu chưa chạy, rồi `tuna_server/scripts/b5_nhac_lich_doi_lich.sql`, kết quả phải là `1, 1, 1`; (3) đưa server mới lên, rồi web. Server mới **không khởi động** nếu thiếu bước 2.

**Giới hạn:** việc nhắc chạy trong tiến trình máy chủ. Render gói miễn phí tự ngủ khi vắng người dùng thì có thể lỡ giờ nhắc; nhắc giữ chuỗi cần khóa VAPID.

Test: 367/367 (thêm TC-AP01–14 trong `qa.notices.js`), smoke dữ liệu mẫu 55/55; đã mở thử giao diện 375px và 1280px, thử tắt mạng bằng Edge. Chưa thử tin đẩy trên điện thoại thật.

### [31/12/2026 +07:00] Báo nghỉ, học bù và thông báo đẩy ra điện thoại (NGHI1, NGHI2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| NGHI1 | **Báo nghỉ một buổi học**: nút Báo nghỉ ở Thời khóa biểu quản trị (lý do bắt buộc, kèm ngày bù nếu đã chốt), **Xếp lịch bù** về sau, **Mở lại** khi báo nhầm. Buổi nghỉ vẫn nằm trong lịch với nhãn đỏ "Nghỉ"; buổi bù kiểm tra trùng phòng, trùng giờ. Mọi sinh viên của buổi (kể cả lớp học cùng, người học ghép) nhận tin ở chuông, thẻ đỏ trên Trang chủ và thanh báo tức thời nếu đang mở web. Nhắc học, xếp lịch tự học và kiểm tra trùng giờ đều bỏ qua buổi nghỉ. Có ghi nhật ký quản trị | Máy chủ: `utils/classNotices.js` (mới), `routes/schedules.routes.js`, `routes/student.routes.js`, `routes/courses.routes.js`, `rules/facts.js`, `utils/sharedClasses.js`, `sockets/chat.socket.js`, `config/db.js`, `server.js`. Quản trị: `components/CancelSessionModal.jsx` (mới), `ManageSchedules.jsx`, `ManageAuditLogs.jsx`. Web: `components/StudentAlerts.jsx` (mới), `ScheduleModal.jsx`, `NotificationModal.jsx`, `layout.jsx`, `HomeSection.jsx`, `TimelinePage.jsx` |
| NGHI2 | **Thông báo đẩy**: sinh viên bấm **Bật** một lần trong ngăn Thông báo, sau đó nhận tin báo nghỉ, học bù cả khi đã đóng TUNA; bấm vào tin mở Thời khóa biểu. Đăng xuất thì máy thôi nhận tin. iPhone phải thêm TUNA vào màn hình chính trước | Máy chủ: `utils/push.js`, `routes/notifications.routes.js` (mới), thư viện `web-push` 3.6.7. Web: `public-web/sw.js`, `services/push.js`, `components/PushPrompt.jsx` (mới), `ProfileSection.jsx` |

**Triển khai (đúng thứ tự):** (1) sao lưu CSDL; (2) chạy `b1_lop_ghep_mon_hoc.sql` nếu chưa chạy, rồi `tuna_server/scripts/b4_bao_nghi_thong_bao.sql` trong Supabase, kết quả phải là `2, 4, 0`; (3) tạo khóa bằng `npx web-push generate-vapid-keys` (chạy trong `tuna_server`), điền `VAPID_PUBLIC_KEY` và `VAPID_PRIVATE_KEY` trên Render; (4) đưa server mới lên, rồi admin và web. Server mới **không khởi động** nếu thiếu bước 2. Thiếu bước 3 thì báo nghỉ vẫn chạy, chỉ không có thông báo đẩy. Không đổi khóa sau khi đã dùng: máy đã bật sẽ ngừng nhận tin tới khi sinh viên mở lại TUNA.

Test: 353/353 (thêm 29 ca trong `qa.notices.js`), smoke dữ liệu mẫu 55/55; đã mở thử giao diện trên máy tính và điện thoại. Chưa thử tin đẩy thật trên điện thoại (cần HTTPS và khóa thật).

### [31/12/2026 +07:00] Học vượt, lớp học ghép, học liệu dùng cho nhiều ngành; sửa liên kết Khung CTĐT – TKB – đề thi (LC1, GHEP1, ST1, CT5, MJ3, EX2, EX3)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| LC1 | Một buổi học có nhiều lớp: ô **Các lớp học cùng** khi thêm/sửa lịch, áp dụng được cho mọi buổi của môn; Excel nhận nhiều lớp trong một ô và gộp các dòng trùng phòng, giờ, giảng viên. Lớp học cùng thấy buổi học trong lịch của mình. Nạp đè lịch một lớp không làm mất buổi của lớp kia | `utils/sharedClasses.js` (mới), `routes/schedules.routes.js`, `rules/facts.js`; `ManageSchedules.jsx`, `components/ClassPicker.jsx` (mới) |
| GHEP1 | **Môn học ghép**: sinh viên gửi yêu cầu học vượt, học lại, cải thiện với lớp khác (kể cả ngành khác) ngay trong Thời khóa biểu; quản trị duyệt ở **Sinh viên > Học ghép** hoặc thêm trực tiếp. Duyệt xong, lịch tự có buổi của lớp học cùng và ẩn buổi cùng môn ở lớp gốc; có báo số buổi trùng giờ. Chuông quản trị báo yêu cầu mới | `routes/courses.routes.js` (mới), `server.js`; `ManageUsers.jsx`, `AdminLayout.jsx`, `components/StudentCourses.jsx` (mới); `tuna_zalo` `CourseRequests.jsx` (mới), `ScheduleModal.jsx` |
| ST1 | Form Đăng học liệu, Tạo đề, Sửa học liệu có ô **Áp dụng cho**: hiện ngành, mã môn, khóa, lớp đang học môn đó, bỏ chọn được từng ngành, thêm được ngành đặt tên môn khác. Gợi ý cho sinh viên dựa trên môn **đang học thật** (kể cả môn học ghép), không chỉ theo ngành và năm | `utils/subjectScope.js` (mới), `routes/library.routes.js`, `ai.routes.js`; `ManageLibrary.jsx`, `components/SubjectScope.jsx` (mới); `LibraryModal.jsx`, `HomeSection.jsx` |
| CT5 | Nạp lại Khung CTĐT không còn làm lịch học mất liên kết và biến khỏi trang Thời khóa biểu | `utils/planLinks.js` (mới), `routes/curriculum.routes.js` |
| MJ3 | Đổi tên ngành thì đổi đồng bộ ở sinh viên, khung, lịch, học liệu, đề thi | `routes/major.routes.js` |
| EX2 | Tạo đề có câu đã nằm trong ngân hàng không còn báo lỗi 500; câu chỉ thuộc đề đang ẩn không bị phát cho sinh viên | `utils/examQuestions.js` (mới), `routes/exams.routes.js`, `utils/questionBank.js` |
| EX3 | **Sửa lỗi nạp đề Excel đọc nhầm cột** (phương án C thành nội dung câu hỏi, đáp án thành A). Đề đã nạp trước bản này có thể sai, dùng `b3_ra_soat_chi_doc.sql` để tìm | `routes/library.routes.js` |

**Triển khai (đúng thứ tự):** (1) sao lưu CSDL; (2) chạy `tuna_server/scripts/b1_lop_ghep_mon_hoc.sql` trong Supabase, kết quả phải là `2, 3, 0`; (3) đưa server mới lên, rồi admin và web. Server mới **không khởi động** nếu chưa có bước 2. Tùy chọn sau đó: `b2_noi_lai_lich_cu.sql` (nối lại lịch cũ đã mất liên kết), `b3_ra_soat_chi_doc.sql` (chỉ đọc, liệt kê đề và học liệu nên xem lại).

Test: 324/324 (thêm 50 ca trong `qa.study.js`), smoke dữ liệu mẫu 55/55; đã mở thử giao diện trên máy tính và điện thoại.

### [30/12/2026 +07:00] Menu admin có màu + chuyển động, căn lại trang Câu hỏi cần duyệt (UI-NAV2, UI-QR2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UI-NAV2 | Mỗi nhóm menu một màu (Tổng quan xanh dương, Đào tạo tím, Sinh viên xanh ngọc, Báo cáo cam, Nội dung xanh lá, Cộng đồng hồng, Hệ thống xám); mục đang mở có thanh màu bên trái và ô biểu tượng tô đặc; nhóm mở/gập trượt mượt, mục con hiện lần lượt; số chờ duyệt "nảy" khi thay đổi; tiêu đề trang có biểu tượng cùng màu; nội dung trang hiện dần khi chuyển mục. Tắt hết chuyển động khi máy bật "giảm chuyển động" | `tuna_admin/src/admin/AdminLayout.jsx`, `admin.css` (Phần 5) |
| UI-QR2 | Bộ lọc trang **Câu hỏi cần duyệt** nằm một hàng, cùng cao 44px: nhóm "Bị nghi sai / Đã ẩn" (có biểu tượng), ô "Môn" (nhãn nằm trong ô), nút tải lại. Ghi chú thành khung thông tin. Thẻ câu hỏi: viền trái màu theo trạng thái, chữ cái A–D trong ô vuông, nhãn "Đáp án hiện tại", giải thích trong khung vàng nhạt, câu chưa ai làm ghi "Chưa có lượt làm" thay vì "0 lượt · —%" | `tuna_admin/src/admin/ManageQuestionReview.jsx`, `admin.css` |

### [30/12/2026 +07:00] Báo cáo học tập + xuất Excel (RP1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| RP1 | Mục menu **Báo cáo học tập** (admin và giảng viên): lọc theo 7–180 ngày, ngành, khóa, lớp; số SV đã duyệt, SV hoạt động (làm bài / điểm danh / dùng AI), lượt làm, tỉ lệ đúng, chuỗi ngày học trung bình; bảng theo lớp, theo môn, danh sách SV ít hoạt động (lâu nhất lên đầu). **Xuất Excel** 4 trang theo đúng bộ lọc. Chỉ đọc dữ liệu, không đổi CSDL; chỉ thấy SV trường mình | `tuna_server/routes/reports.routes.js` (mới), `server.js`; `tuna_admin/src/admin/ManageReports.jsx` (mới), `AdminLayout.jsx` |

Test: 274/274 (thêm TC-RP01–05).

### [30/12/2026 +07:00] Menu admin mới, quản lý trường, nhật ký quản trị, duyệt câu hỏi bị nghi sai (UI-NAV1, PF1, AUD1, QR1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UI-NAV1 | Menu trái kiểu sáng: nền trắng, icon nét, mục đang chọn nền xanh nhạt, số chờ duyệt màu cam. 9 mục gom thành 6: Tổng quan, **Đào tạo** (Ngành, Khung CTĐT, TKB), Sinh viên, **Học liệu & câu hỏi**, Thảo luận, **Hệ thống** (chỉ super admin). Nhóm bấm để mở/gập, tự mở khi chuyển tới trang con; nhóm gập vẫn hiện tổng số chờ. Tên + vai trò và nút Đăng xuất xuống cuối; đầu menu hiện tên ngắn của trường | `tuna_admin/src/admin/AdminLayout.jsx`, `admin.css` (Phần 5) |
| PF1 | Trang **Trường & tên miền** cho quản trị hệ thống (super admin có email trong biến mới `PLATFORM_ADMIN_EMAILS`): xem trường + số SV/quản trị; thêm trường mới (trường + đuôi email + super admin đầu tiên trong một giao dịch, trả mật khẩu tạm một lần); sửa tên/màu/logo; thêm/xóa đuôi email (chặn Gmail…, chặn đuôi trùng hoặc chồng lấn tên miền trường khác, không xóa đuôi cuối); thêm/sửa/ẩn cơ sở; tạm ngưng/mở lại (gõ lại mã trường, không tự khóa trường mình). Chưa chạy `a2_truoc_khi_them_truong.sql` thì từ chối thêm trường thứ hai. Sửa câu kiểm tra cuối của script đó (trước luôn ra `con_sot = 1` vì khớp nhầm khóa chính `questions_pkey`) | `tuna_server/routes/platform.routes.js` (mới), `middlewares/auth.js` (`requirePlatformAdmin`), `server.js`, `scripts/a2_truoc_khi_them_truong.sql`, `.env.example`; `tuna_admin/src/admin/ManageSchools.jsx` (mới) |
| AUD1 | Trang **Nhật ký quản trị** (super admin): ai làm gì, lúc nào; tìm, lọc theo loại và ngày, 30 dòng/trang; chỉ thấy nhật ký trường mình. Ghi thêm nhật ký cho duyệt/từ chối/sửa/xóa SV, tạo/sửa/khóa/xóa tài khoản quản trị, duyệt cấp quyền, đặt lại mật khẩu, mọi thao tác quản lý trường và duyệt câu hỏi | `tuna_server/utils/audit.js` (mới), `routes/admin.routes.js` (`GET /audit-logs`), `users.routes.js`, `staff.routes.js`; `tuna_admin/src/admin/ManageAuditLogs.jsx` (mới) |
| QR1 | Trang **Câu hỏi cần duyệt**: câu AI bị tự ngừng phát (≥ 20 lượt, < 10% đúng) kèm tỉ lệ đúng và % sinh viên chọn từng phương án; sửa câu/đáp án rồi phát lại, xác nhận đáp án đúng, hoặc ẩn hẳn; tab Đã ẩn để phát lại. Câu đã duyệt không bị tự đánh dấu lại. Chỉ hiện câu thuộc ngân hàng công khai (câu từ tài liệu riêng của SV không lộ) | `tuna_server/routes/questionReview.routes.js` (mới), `routes/exams.routes.js`; `tuna_admin/src/admin/ManageQuestionReview.jsx` (mới) |

**Triển khai:** không đổi cấu trúc CSDL. Trên Render, service `tuna_server` thêm biến `PLATFORM_ADMIN_EMAILS` = email của bạn (tài khoản super_admin), rồi deploy lại server và admin. Test: 269/269 (thêm 23 ca TC-PF, TC-QR, TC-AU, TC-PF14).

### [30/12/2026 +07:00] Vá lỗ hổng thư viện, web lên Vite 8, chat không còn nối lại liên tục, dọn code OTP cũ (DEP2, CHAT-SOCK1, OTP-RM1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| DEP2 | `npm audit` còn 0 lỗ hổng ở server, admin, web (trước: 8, 11, 7). Server/admin: `npm audit fix` (cùng bản lớn: multer, ws, engine.io, body-parser, vite, cross-spawn…). Web: Vite 5 → 8, `@vitejs/plugin-react` 4 → 6 (cùng bản admin đang dùng); `build.target` giữ mức của Vite 5 (es2020, Safari 14, Chrome 87) để máy cũ vẫn chạy; `vite.config.js` → `vite.config.mjs` (hết cảnh báo cấu hình); `tailwind.config.js` khai báo `content` kiểu mới, bỏ `darkMode` theo `zaui-theme` của Zalo (CSS ra giống hệt) | `package.json`, `package-lock.json` cả 3 dự án; `tuna_zalo/vite.config.mjs`, `tailwind.config.js` |
| CHAT-SOCK1 | Kênh chat không còn ngắt rồi nối lại socket mỗi khi mở xem ảnh, gõ biệt danh hay bật ẩn danh (trước có thể lỡ tin trong lúc nối lại); chỉ nối lại khi đổi tài khoản | `tuna_zalo/src/pages/index/ChatSection.jsx` |
| OTP-RM1 | Bỏ tham số `forgetLogin` (ghi nhớ email/MSSV của màn OTP cũ, không còn tác dụng); vẫn dọn khóa cũ `tuna_login_prefill` khi đăng xuất. Sửa chú thích còn nhắc OTP; `tests/README.md` đúng số ca (245) và ví dụ đăng nhập Google | `src/services/session.js`, `index.jsx`, `ProfileSection.jsx`, `config.js`, `aiService.js`; `tuna_server/tests/README.md` |
| DC2 | Xóa state menu thả xuống không dùng (`activeMenuData`, `menuDropdownRef`, bắt click ra ngoài) | `tuna_admin/src/admin/ManageSchedules.jsx` |

### [30/12/2026 +07:00] Sửa "Quên mật khẩu" admin lỗi 500, gỡ thư viện thừa, bộ test tự dọn, nút Google co giãn (RST1, DEP1, QA-CLEAN1, UI-LOGIN3)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| RST1 | Cột `users.otp_code` VARCHAR(6) không chứa được dấu `RESET_REQ` (9 ký tự) nên admin bấm "Quên mật khẩu" bị lỗi 500. Server tự nới cột lên VARCHAR(20) khi khởi động (chỉ chạy khi cột còn ngắn, không ghi lại bảng). Thêm ca TC-A15 | `tuna_server/config/migrations.js` (`ensureAvatarSchema`), `tests/schema.sql`, `tests/seed/01_tao_bang.sql`, `tests/qa.harness.js` |
| DEP1 | Gỡ thư viện không dùng: `nodemailer` (server); `pdfjs-dist`, `dotenv`, `cross-env`, `postcss-cli`, `postcss-preset-env` (web); `multer`, `xlsx` (admin). `socket.io-client` của server chuyển sang devDependencies (chỉ bộ test dùng) | `package.json`, `package-lock.json` của `tuna_server`, `tuna_zalo`, `tuna_admin` |
| QA-CLEAN1 | Bộ test tự xóa trường thứ 2 còn sót khi lượt trước dừng giữa chừng (trước đây lượt sau lỗi "school_id NOT NULL") | `tuna_server/tests/qa.harness.js` (`purgeExtraSchools`) |
| UI-LOGIN3 | Nút Google vẽ lại theo bề rộng mới khi xoay màn hình/kéo cửa sổ; nút "Dùng tài khoản Google khác" căn giữa | `tuna_zalo/src/pages/index/index.jsx`, `src/css/app.scss` |

Có thể xóa biến `BREVO_API_KEY`, `SMTP_USER` trên Render (không còn dùng từ GG-LOGIN1).

### [30/12/2026 +07:00] Gỡ bỏ Zalo Mini App, chỉ còn bản web (ZALO-RM1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| ZALO-RM1 | Web sinh viên thành bản duy nhất: `index.web.html` → `index.html`, `vite.config.web.js` → `vite.config.js`, `main.web.jsx` → `main.jsx`; `npm run dev` / `npm run build` (giữ tên cũ `dev:web`, `build:web`, vẫn ra `dist-web/`). Xóa `app.jsx`, `clock.jsx`, `app-config.json`, `zmp-cli.json`, cấu hình Vite của Zalo; gỡ gói `zmp-sdk`, `zmp-ui`, `zmp-vite-plugin`; bỏ `autoZaloLogin`. Server: bỏ CORS cho `zdn.vn`, `zalo.me`, `zaloapp.com`, `zbrowser://`; bỏ thẻ và trang xác thực Zalo Developers, `POST /api/webhook/zalo`, `POST /api/auth/zalo-login`. Giữ cột `zalo_id` trong CSDL (dữ liệu cũ) | `tuna_zalo/` (package.json, package-lock.json, index.html, vite.config.js, src/main.jsx, src/pages/index/index.jsx, src/services/authService.js, README.md, chú thích ở Header/ScreenBar/AppToast/ConfirmSheet/backStack/app.scss); `tuna_server/server.js`, `routes/auth.routes.js`, `routes/users.routes.js`, `tests/qa.harness.js`; `.gitignore` |

### [30/12/2026 +07:00] Sinh viên đăng nhập bằng Google, bỏ email + OTP (GG-LOGIN1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| GG-LOGIN1 | Web sinh viên chỉ còn nút "Đăng nhập với Google". Server kiểm tra token Google (email đã xác minh), nhận ra trường theo đuôi email trong `school_email_domains`; lần đầu hỏi MSSV (họ tên điền sẵn theo Google), tạo tài khoản thuộc đúng trường, Chờ duyệt; lịch học/thi hiện theo lớp sau khi giảng viên duyệt như trước. Bỏ cổng `send-otp`, `verify-otp` và gửi thư Brevo. `GOOGLE_CLIENT_ID` nhận nhiều Client ID cách nhau dấu phẩy (dùng chung với đăng nhập admin, chuẩn bị cho app Android/iOS). Chặn: email ngoài trường, email admin, tài khoản bị vô hiệu hóa, email đã gắn Google khác, MSSV trùng trong trường, bấm trùng | `tuna_server/routes/auth.routes.js`, mới `tuna_server/utils/googleAuth.js`, `tests/qa.harness.js`; `tuna_zalo/src/pages/index/index.jsx`, `src/css/app.scss`, `.env.example` (`VITE_GOOGLE_CLIENT_ID`) |

Cần làm khi triển khai: đặt `VITE_GOOGLE_CLIENT_ID` khi build web sinh viên; thêm địa chỉ web sinh viên vào *Authorized JavaScript origins* của OAuth Client trên Google Cloud Console.

### [30/12/2026 +07:00] Làm mới trang đăng nhập admin và sinh viên (UI-LOGIN2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UI-LOGIN2 | Sinh viên: nền xanh TUNA, đường lộ trình học sáng dần theo bước đăng nhập, 6 ô mã OTP, laptop chia hai cột. Admin: chia đôi màn hình, hình minh họa thời khóa biểu/sách/biểu đồ, ô nhập có nhãn, nút Google không tràn khung trên điện thoại. Hiệu ứng CSS, tự tắt khi máy bật giảm chuyển động. Luồng đăng nhập giữ nguyên | `tuna_zalo/src/pages/index/index.jsx`, `src/css/app.scss`, ảnh mới `src/static/logo-144.png` (5 KB); `tuna_admin/src/admin/AdminLogin.jsx`, `admin.css` |

### [30/12/2026 +07:00] Giao diện gọn, chữ không bị cắt cho web admin và web sinh viên (UX-ADM1, UX-SV1, EX-OPT1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UX-ADM1 | Mỗi trang một tiêu đề; Tổng quan còn việc cần duyệt, số liệu chính, nhật ký; bộ lọc phụ sau nút "Lọc"; trên điện thoại bảng thành thẻ; nút Sửa/Xóa luôn thấy; duyệt sinh viên ngay ở danh sách chờ; giảng viên chỉ thấy mục mình dùng được; sửa icon dính chữ và "Invalid Date" ở chuông | `tuna_admin/index.html`, `src/main.jsx`, `src/admin/*.jsx` (11 file), file mới `src/admin/admin.css`, `src/admin/components/MoreFilters.jsx` |
| UX-SV1 | Chữ nhỏ nhất 12px; tên môn, ngành, tệp tự xuống dòng; nút cao từ 40px; mỗi thẻ còn tên, thời gian, một nút chính (thông tin phụ nằm trong "Chi tiết", "Lọc", "Vì sao học môn này?"); khảo sát chia 3 bước, tự bật một lần mỗi tài khoản rồi còn thẻ nhắc ở Trang chủ | `tuna_zalo/src/css/app.scss`, `src/components/` (khảo sát, lịch, thư viện, thông báo, khung trang), `src/pages/index/` |
| EX-OPT1 | Đề trắc nghiệm trong Thư viện hiện đủ nội dung đáp án A–D (trước đây ô đáp án trống); đề chưa có câu hỏi thì báo rõ | `tuna_zalo/src/components/LibraryModal.jsx` |

Không đổi server, CSDL, thư viện. Cần đưa lại cả web admin, web sinh viên và bản Zalo lên.

### [29/12/2026 +07:00] Tách dữ liệu, chat và đăng nhập theo từng trường (MT-A2, MT-A3, CHAT-PRIV3)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| MT-A2 | Server tra trường từ tài khoản; PostgreSQL chỉ cho mỗi truy vấn thấy và ghi dữ liệu của trường đó (23 bảng). Trường đăng nhập nhận ra qua đuôi email trong `school_email_domains`, sinh viên không phải chọn trường. **Thứ tự triển khai:** sao lưu → chạy `scripts/a2_tach_du_lieu.sql` trên Supabase (kết quả 26 / 0 / true) → đưa server mới lên → đưa web, Zalo, admin lên. Thiếu bước SQL thì server mới không khởi động. `scripts/a2_truoc_khi_them_truong.sql` chỉ chạy ngay trước khi thêm trường thứ hai. Gỡ: dùng lại server cũ rồi chạy `scripts/a2_go_bo.sql` | `tuna_server/config/db.js`, `middlewares/auth.js`, `server.js`, `routes/` (auth, ai, curriculum, library, major, questions, schedules, staff, users), `utils/questionBank.js`, `scripts/a2_*.sql`, `scripts/migrate-schools.js`, `tests/` |
| MT-A3 | Tin chat, đang gõ, thu hồi, xóa tin, cảnh cáo chỉ tới người cùng trường | `tuna_server/sockets/chat.socket.js`, `routes/community.routes.js` |
| CHAT-PRIV3 | Kết quả duyệt hồ sơ chỉ gửi tới sinh viên đó và quản trị viên cùng trường (trước đây mọi máy đang kết nối đều nhận, có lúc kèm MSSV) | `sockets/chat.socket.js`, `routes/users.routes.js`, `tuna_zalo/src/pages/index/ProfileSection.jsx`, `tuna_admin/src/admin/ManageUsers.jsx` |
| UX-LOGIN1 | Màn đăng nhập không ghi cứng đuôi email CTUT; lỗi email hiện ngay dưới ô nhập và con trỏ quay về ô đó | `tuna_zalo/src/pages/index/index.jsx` |

### [29/12/2026 +07:00] Nền tảng nhiều trường, đợt A1: cấu trúc CSDL (MT-A1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| MT-A1 | Thêm bảng `schools`, `campuses`, `school_email_domains`; 14 bảng có `school_id` (dữ liệu cũ thuộc trường số 1 = CTUT); `users`, `schedules` có `campus_id`; 7 ràng buộc không trùng theo từng trường. Không tự chạy khi server khởi động. Sao lưu CSDL rồi dùng **một** trong hai cách: dán `scripts/a1_nhieu_truong.sql` vào Supabase SQL Editor, hoặc `npm run migrate:schools` (chỉ kiểm tra), rồi thêm `-- --apply --da-sao-luu`. Gỡ: `-- --revert --da-sao-luu`. **Chưa tách dữ liệu giữa các trường: không thêm trường thứ hai trước khi xong A2, A3.** Thêm 11 ca kiểm thử TC-MT01–11 | `tuna_server/config/migrations.js`, `scripts/migrate-schools.js`, `scripts/a1_nhieu_truong.sql`, `package.json`, `tests/qa.harness.js`, `tests/seed/00_xoa_bang_test.sql`, `tests/seed/01_tao_bang.sql` |

### [29/12/2026 +07:00] Bản web chạy dev: icon không còn thành ô vuông (WEB2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| WEB2 | `npm run dev:web` chặn đọc font Bootstrap Icons ở `node_modules` thư mục gốc (403) nên mọi icon thành ô vuông. Đã cho phép đọc thư mục này; `.env` vẫn bị chặn. Bản build không bị lỗi này | `tuna_zalo/vite.config.web.js` |

### [29/12/2026 +07:00] Bản web TUNA; cảnh cáo/khóa chỉ gửi đúng người (WEB1, CHAT-PRIV2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| WEB1 | TUNA chạy được trên trình duyệt, không cần Zalo, dùng chung toàn bộ màn hình với Mini App. Thêm được vào màn hình chính (manifest + icon). Máy tính/tablet hiển thị trong cột 480px giữa màn hình. Chạy thử `npm run dev:web`; build `npm run build:web` ra `tuna_zalo/dist-web`. Đưa lên Render Static Site: Root Directory `tuna_zalo`, Build Command `npm install --prefix .. && npm install && npm run build:web`, Publish Directory `dist-web`. Tên miền ngoài `*.onrender.com` phải khai báo trong `ALLOWED_ORIGINS` của server. Bản Zalo không đổi | `tuna_zalo/vite.config.web.js`, `index.web.html`, `src/main.web.jsx`, `public-web/`, `src/css/app.scss`, `package.json`, `.gitignore` |
| CHAT-PRIV2 | Sự kiện cảnh cáo, khóa, mở khóa chỉ gửi tới người bị xử lý (trước đây mọi máy đang kết nối đều nhận ID, lý do, có khi cả tên). Hộp thoại khóa chat nay hiện ngay. Thêm 4 ca kiểm thử TC-CP13–16 | `tuna_server/sockets/chat.socket.js`, `routes/community.routes.js`, `tests/qa.harness.js` |

### [29/12/2026 +07:00] Chat cộng đồng: tin ẩn danh không còn lộ người gửi, phải đăng nhập mới đọc được (CHAT-PRIV1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| CHAT-PRIV1 | Lưu cờ `community_messages.is_anonymous` (cột mới, tự thêm khi server khởi động). Tin ẩn danh gửi tới sinh viên bỏ `user_id`, tên, MSSV, lớp, ảnh đại diện; quản trị viên vẫn thấy người gửi. `GET /messages/:category` và sự kiện chat trực tiếp chỉ dành cho người đã đăng nhập. Sự kiện "đang soạn tin" không còn kèm MSSV/biệt danh. App nhận ra tin của mình qua `isMine`. Tin ẩn danh gửi trước bản này không có cờ nên vẫn hiện tên thật. Thêm 12 ca kiểm thử TC-CP01–12 | `tuna_server/config/migrations.js`, `server.js`, `routes/community.routes.js`, `sockets/chat.socket.js`, `tests/qa.harness.js`, `tests/seed/01_tao_bang.sql`, `tuna_zalo/src/pages/index/ChatSection.jsx` |

### [11/12/2026 +07:00] Lộ trình tự học dùng đúng số tín chỉ của từng môn (TC1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| TC1 | Thành phần `0,7·C` trong trọng số WRR dùng số tín chỉ thật của môn (2/3/4…), không còn cố định 3 cho mọi môn. Thứ tự lấy: số tín chỉ client gửi kèm môn (số nguyên 1–10) → khung CTĐT (ưu tiên đúng lớp, rồi đúng ngành + khóa, rồi bất kỳ) → mặc định 3. Ví dụ môn trung bình, chưa làm bài, không sắp thi: 2 TC = 4,72; 3 TC = 5,42; 4 TC = 6,12 (trước đây đều 5,42). Chỉ lộ trình tạo mới bị ảnh hưởng | `tuna_server/routes/schedules.routes.js` |

### [09/12/2026 +07:00] Đăng nhập lại không phải khai MSSV/họ tên; chặn đổi danh tính lách bước duyệt (LOGIN1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| LOGIN1 | Màn đăng nhập Zalo chỉ hỏi email, rồi OTP. `send-otp` trả cờ `needsProfile` (true/false, không trả tên/MSSV): tài khoản mới hoặc hồ sơ chưa duyệt mới hiện ô MSSV + họ tên ở bước OTP; tài khoản đã duyệt chỉ cần email + OTP. `verify-otp` không ghi đè MSSV/họ tên của hồ sơ đã duyệt. `POST /api/student/link` đổi họ tên/MSSV/ngành/lớp thì đưa hồ sơ về Chờ duyệt (giống `/users/sync`). Thêm 6 ca kiểm thử TC-LG01–06 | `tuna_server/routes/auth.routes.js`, `tuna_server/routes/student.routes.js`, `tuna_server/tests/qa.harness.js`, `tuna_zalo/src/pages/index/index.jsx` |

### [08/12/2026 +07:00] App Zalo: người đăng nhập sau trên cùng máy không còn thấy bài của người trước (PRIV1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| PRIV1 | Bỏ bộ nhớ tạm dùng chung mọi tài khoản (`tuna_cached_tasks_master`, `tuna_cached_tasks`, `tuna_cached_docs`): chỉ đọc/ghi cache theo tài khoản; chưa xác định được người dùng thì không dùng cache. Xóa các khóa chung cũ khi app khởi động và khi đăng xuất/hết phiên. Trước đây tk2 đăng nhập sau tk1 trên cùng máy thấy (và có thể đẩy lên tài khoản mình) bài trắc nghiệm/tóm tắt của tk1. Server vốn đã chặn theo token nên không đổi | `tuna_zalo/src/services/aiService.js`, `tuna_zalo/src/services/session.js`, `tuna_zalo/src/pages/index/AIHubSection.jsx`, `tuna_zalo/src/pages/index/DocsSection.jsx` |

### [08/12/2026 +07:00] AI đọc đúng nội dung tệp Word/PDF; tự thử lại khi Gemini quá tải (DOC-TXT1, AI-RETRY1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| DOC-TXT1 | Lấy chữ thật lúc tải tệp: .docx bằng mammoth `extractRawText`, PDF bằng pdf.js `getTextContent`, .txt giữ nguyên. Trước đây .docx bị đọc như file chữ (ra ký tự rác) hoặc chỉ lưu "Tài liệu: tên file" nên AI tạo câu hỏi vô nghĩa. .doc/.pptx/.xlsx và PDF scan báo cần lưu lại thành .docx/PDF có chữ. Tài liệu cũ nội dung rác bị chặn khi tạo câu hỏi, kèm nhắc tải lại. Nút tải hiện "Đang đọc tệp…" và khóa khi đang đọc. Học liệu lưu từ Thư viện cũng lấy chữ thật | `tuna_zalo/src/services/extractText.js` (mới), `tuna_zalo/src/pages/index/AIHubSection.jsx`, `tuna_zalo/src/pages/index/DocsSection.jsx`, `tuna_zalo/src/components/LibraryModal.jsx` |
| AI-RETRY1 | Gemini báo quá tải (503/UNAVAILABLE), 429 hoặc lỗi mạng ngắn: chờ ~1,5 s rồi ~4 s, thử lại cùng model tối đa 2 lần rồi mới chuyển model dự phòng; lỗi cố định (sai key, chặn vị trí) chuyển ngay. Danh sách model đổi được qua biến `GEMINI_MODELS` trên Render | `tuna_server/utils/gemini.js` |

### [08/12/2026 +07:00] Server không còn sập khi database ngắt kết nối (DB-ERR1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| DB-ERR1 | Thêm `pool.on('error')`: kết nối rảnh bị Supabase/mạng cắt (57P01…) chỉ ghi log, pool tự mở kết nối mới; trước đây lỗi này làm tắt cả server và Render phải khởi động lại | `tuna_server/config/db.js` |

### [08/12/2026 +07:00] Server: ưu tiên IPv4 khi gọi ra ngoài, giữ nguyên lý do lỗi 503 ở production (AI-GEO1, AI-ERR3)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| AI-GEO1 | `dns.setDefaultResultOrder('ipv4first')` đầu server: thử khắc phục Gemini báo "User location is not supported" khi máy chủ Render đi ra bằng IPv6 bị nhận nhầm vị trí. Không có IPv4 thì vẫn dùng IPv6 | `tuna_server/server.js` |
| AI-ERR3 | Bộ lọc lỗi production không đè câu của mã 503 (câu viết sẵn: AI chưa tạo được câu hỏi, hết lượt AI, AI tạm dừng, Google đăng nhập chưa cấu hình); lỗi 500 vẫn bị che "Lỗi máy chủ nội bộ" | `tuna_server/server.js` |

### [08/12/2026 +07:00] App Zalo: hiện đúng lý do khi AI không tạo được bài, bài lỗi không còn nằm trong "Bài tập đã lưu" (AI-ERR1, AI-ERR2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| AI-ERR1 | Lỗi 502/503/504 có kèm câu tiếng Việt từ server (hết lượt AI, AI tạm dừng, AI chưa tạo được câu hỏi…) thì hiện đúng câu đó; chỉ khi Render trả trang HTML lúc khởi động mới báo "Máy chủ đang khởi động". Câu kỹ thuật "Server không trả về JSON hợp lệ" không còn lọt ra người dùng | `tuna_zalo/src/services/friendlyError.js` |
| AI-ERR2 | Tạo trắc nghiệm/thẻ nhớ thất bại thì bỏ cờ tự lưu; "Bài tập đã lưu" chỉ hiện bài đã tạo xong (ẩn cả bài lỗi cũ còn cờ lưu); xóa/dọn lịch sử thì xóa hẳn tác vụ lỗi | `tuna_zalo/src/pages/index/AIHubSection.jsx`, `tuna_zalo/src/pages/index/TasksSection.jsx` |

### [04/12/2026 +07:00] App Zalo: lời chào theo khung giờ đúng hơn, tự đổi khi sang khung mới (GR1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| GR1 | 05–10h "Chào buổi sáng", 11–12h "Chào buổi trưa", 13–17h "Chào buổi chiều", 18–21h "Chào buổi tối", 22–04h "Khuya rồi, nghỉ sớm nhé" (trước đây 0h–5h hiện "Chào buổi sáng", không có buổi trưa). Kiểm tra mỗi phút nên để app mở qua mốc giờ vẫn đổi đúng | `tuna_zalo/src/services/greeting.js` (mới), `tuna_zalo/src/components/layout.jsx` |

### [04/12/2026 +07:00] Trang Quản lý ngành: cột Khóa tuyển sinh gọn 1 dòng khi ngành có nhiều khóa (UI-MJ2)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UI-MJ2 | 1–2 khóa hiện đủ nằm ngang; từ 3 khóa liên tiếp hiện "Khóa 2022 – 2026" + "5 khóa"; từ 3 khóa rời rạc hiện 2 khóa đầu + nút "+N" (bấm xem đủ, bấm lại thu gọn); ALL hiện "Mọi khóa đang mở"; rê chuột xem đủ danh sách. Hàm mới `compactCohorts` (bỏ trùng "K23"/"Khóa 2023", sắp theo năm). Giá trị lưu không đổi | `tuna_admin/src/admin/cohort.js`, `tuna_admin/src/admin/ManageMajors.jsx` |

### [04/12/2026 +07:00] Khung CTĐT quản lý theo ngành + khóa, bỏ ô Lớp (CT4); ô Lớp trang TKB lọc đúng ngành/khóa + cột Lớp (SC6); trang Sinh viên tìm theo MSSV (UI-US1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| CT4 | Trang Khung CTĐT bỏ ô "Lớp học" (các lớp cùng khóa học chung khung). Thêm môn → thêm cho mọi lớp của khóa (trước đây tạo dòng không ghi lớp, SV không thấy). Sửa/xóa dòng gộp (`?scope=group`) → đổi ở mọi lớp cùng ngành + khóa + học kỳ + mã môn; hộp sửa và hộp xác nhận ghi rõ số lớp. Nhập Excel → nạp cho mọi lớp của khóa trong 1 giao dịch (trước đây lưu vào lớp ảo "Chưa xếp lớp"); file không có học phần nào → báo lỗi, giữ nguyên khung cũ. Lớp của khóa = lớp đã có khung + lớp của SV đã duyệt | `tuna_server/routes/curriculum.routes.js`, `tuna_admin/src/admin/ManageCurriculum.jsx` |
| SC6 | Trang TKB: ô Lớp chỉ hiện lớp thuộc ngành + khóa đang chọn (trước đây hiện mọi lớp, vd ANM2611 khi xem HTTT K23), đổi ngành/khóa thì về "Tất cả các lớp"; xem tất cả lớp thì bảng có cột Lớp ("Chung khóa" cho lịch chung). `admin/meta-options` trả thêm `classInfo` (lớp, ngành, khóa) | `tuna_server/routes/schedules.routes.js`, `tuna_admin/src/admin/ManageSchedules.jsx` |
| UI-US1 | Trang Sinh viên: ô "Lớp sinh hoạt" đổi thành ô "MSSV" (gõ một phần, không phân biệt hoa thường, lọc ngay trên trình duyệt); lọc lớp vẫn gõ vào ô tìm kiếm thông minh | `tuna_admin/src/admin/ManageUsers.jsx` |

### [04/12/2026 +07:00] Trang TKB admin: chuyển trang giống trang Người dùng, thanh lọc loại lịch bo tròn (UI-SC6)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| UI-SC6 | Thanh chuyển trang đổi từ dãy nút số (tới 22 nút) sang kiểu trang Người dùng: chọn số dòng 5/8/15/25/50, "(Dòng 1 - 8 / 172 lịch)", nút « ‹ trang/tổng › ». Bộ lọc Tất cả / Lý thuyết / Thực hành / Lịch thi thành thanh viên thuốc nền xám, mục đang chọn bo tròn màu xanh; đổi bộ lọc thì về trang 1 | `tuna_admin/src/admin/ManageSchedules.jsx` |

### [04/12/2026 +07:00] Khung CTĐT gộp môn trùng khi xem "Tất cả các lớp" (CT3), thêm 2 lớp mẫu CNTT2311 + KTPM2411 (SEED4)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| CT3 | `GET /api/curriculum` ở chế độ "Tất cả các lớp": các lớp cùng khóa dùng chung khung nên mỗi môn (cùng học kỳ + mã môn) chỉ trả 1 dòng, kèm `class_count`. Trang Khung CTĐT hiện nhãn "N lớp" và ẩn nút sửa/xóa ở dòng gộp (chọn 1 lớp cụ thể để sửa). `meta-options` của Khung CTĐT: ngành `applied_cohort = 'ALL'` nhận mọi khóa đang mở (trước đây CNTT hiện "Chưa có khóa") | `tuna_server/routes/curriculum.routes.js`, `tuna_admin/src/admin/ManageCurriculum.jsx` |
| SEED4 | Dữ liệu mẫu thêm lớp CNTT2311 (CNTT K23, đang Năm 4 Kỳ 1: Big Data + thực tập) và KTPM2411 (KTPM K24, Năm 3 Kỳ 1: SOA, QA/QC, Web Fullstack, Agile), mỗi lớp khung CTĐT 4 năm + TKB 15 tuần (thực hành, sinh hoạt lớp, thi giữa kỳ, thi cuối kỳ) + 5 SV có điểm các kỳ đã qua. 45 tài khoản cũ và lịch của 6 lớp cũ giữ nguyên nội dung (chỉ id của lịch thi/lịch chung đổi số) | `tuna_server/tests/seed/`: `school.js`, `gen.js`, `02_du_lieu_mau.sql` (sinh lại), `smoke.js` (47 kiểm tra) |

### [04/12/2026 +07:00] Trang TKB admin tách khóa + mở đúng kỳ đang học (SC5), nhãn "Khóa 2024" (E), dữ liệu học liệu khớp CTĐT (SEED3), ưu tiên học liệu của SV (LIB-PRIO)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| SC5 | `meta-options` tách ngành nhiều khóa ("K23, K24" -> K23, K24), ngành "ALL" nhận mọi khóa đang mở trong `academic_cohorts`, trả thêm `cohortYears` (năm nhập học). `admin/list` lọc khóa khớp đúng 2 số cuối (trước đây K23 không ra lịch khi khóa lưu dạng gộp). Trang TKB tự chọn Năm/Kỳ hiện tại của khóa đang chọn (năm học bắt đầu tháng 9; ngành 2 kỳ/năm tính riêng), vẫn đổi tay được | `tuna_server/routes/schedules.routes.js`; `tuna_admin/src/admin/ManageSchedules.jsx`, `cohort.js` (`currentTermOf`) |
| E | Ô chọn khóa và dòng tóm tắt ở trang TKB + Khung CTĐT hiện "Khóa 2024" thay cho "K24" (giá trị lưu vẫn là "K24") | `ManageSchedules.jsx`, `ManageCurriculum.jsx` |
| SEED3 | Năm/kỳ của học liệu và đề thi mẫu khớp khung CTĐT (CSDL: Năm 2 Kỳ 1, Lập trình Web: Năm 3 Kỳ 1); thêm 4 học liệu môn đang học của HTTT2311 (IoT, Hệ thống phân tán) và HTTT2411 (Phát triển ứng dụng Web, video Khai phá dữ liệu). File mới `00_lam_trong_du_lieu.sql`: TRUNCATE 23 bảng + đếm lại id, dùng khi bảng đã có dữ liệu (lỗi duplicate key) | `tuna_server/tests/seed/`: `gen.js`, `content.js`, `02_du_lieu_mau.sql` (sinh lại), `00_lam_trong_du_lieu.sql` (mới), `smoke.js` (40 kiểm tra) |
| LIB-PRIO | Kho học liệu của SV: học liệu đúng ngành + đúng năm/kỳ đang học (theo hồ sơ khảo sát) xếp đầu, rồi đến đúng ngành, rồi còn lại. Chỉ sắp xếp, không ẩn; mọi SV vẫn xem được toàn bộ học liệu đã đăng | `tuna_zalo/src/components/LibraryModal.jsx` |

Kiểm thử: hàm `currentTermOf` 12/12 ca; nạp 00->01->02 và (TRUNCATE->02, chạy 2 lần) trên schema giống Supabase của bạn: smoke 40/40 cả hai; QA 186/186; build tuna_admin và tuna_zalo thành công.

### [04/12/2026 +07:00] Thời khóa biểu hợp lý + mở rộng dữ liệu test (SEED2) và script xuất Excel (XL1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| SEED2 | Khung CTĐT đủ 4 năm của 4 ngành (HTTT, CNTT, KTPM, An Ninh Mạng) theo danh sách môn của trường; 6 lớp đặt tên theo quy ước `<NGÀNH><năm vào><số lớp>` (HTTT2311, HTTT2312, HTTT2411, CNTT2411, KTPM2511, ANM2611), MSSV = `<lớp><3 số>` (vd HTTT2311001). Thời khóa biểu học kỳ 15 tuần: mỗi môn cố định thứ/tiết/phòng/giảng viên, ưu tiên Thứ 2-6, thực hành phòng máy 2 tuần/lần, nghỉ lễ có buổi học bù, sinh hoạt lớp định kỳ, thi giữa kỳ sáng Thứ Bảy tuần tới, thi cuối kỳ 2 tuần sau học kỳ. Bộ sinh tự báo lỗi nếu trùng giờ theo lớp/giảng viên/phòng. Thêm ngành An Ninh Mạng, Khoa Học Máy Tính (chưa có lớp), khóa K26, 3 GV (gv.tu, gv.vinh, gv.hanh) và 25 SV có điểm mọi học kỳ đã qua (tổng tín chỉ khớp điểm). 17 tài khoản mặc định giữ nguyên id, email, zalo_id, mật khẩu, trạng thái và dữ liệu hoạt động; chỉ đổi lớp/MSSV sang quy ước mới | `tuna_server/tests/seed/`: `school.js` (mới: CTĐT + xếp lịch), `gen.js` (dùng school.js, mật khẩu băm cố định), `smoke.js` (+11 kiểm tra), `02_du_lieu_mau.sql` (sinh lại) |
| XL1 | Script tải toàn bộ CSDL về Excel: mỗi bảng một sheet + sheet "Tổng quan"; kết nối chỉ đọc; chuỗi kết nối lấy từ biến môi trường `TUNA_DB_URL`; mặc định ẩn `password_hash`, `otp_code`, ảnh nhị phân (`--khong-an` để lấy nguyên văn); giờ đổi về giờ Việt Nam | `tuna_python/xuat_excel.py`, `tuna_python/requirements-xuat-excel.txt`; `.gitignore` bỏ qua `tuna_du_lieu_*.xlsx` |

Kiểm thử (PostgreSQL 17 cô lập, cổng 55432): nạp 00 → 01 → 02 không lỗi; truy vấn kiểm tra 0 trùng giờ lớp/GV/phòng, thứ khớp ngày, cả 6 lớp có lịch tuần này và lịch thi trong 14 ngày; so với bộ cũ, 17 tài khoản mặc định giống hệt từng cột (trừ lớp/MSSV) và dữ liệu streak, lộ trình, bài AI, token, tin nhắn, tài liệu, điểm, lượt làm bài của họ không đổi; `smoke.js` 37/37; QA 186/186; xuất Excel 23 bảng / 1.791 dòng khớp số dòng trong CSDL, ẩn dữ liệu nhạy cảm đúng, lệnh ghi bị chặn.

### [04/12/2026 +07:00] Bộ dữ liệu kiểm thử toàn diện cho Supabase test (SEED1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| SEED1 | Bộ SQL dựng CSDL test từ đầu: `00_xoa_bang_test.sql` (xóa 23 bảng, chỉ dùng cho test), `01_tao_bang.sql` (cấu trúc 23 bảng, khóa ngoại, ràng buộc, chỉ mục, xuất từ CSDL test đã khớp CSDL thật), `02_du_lieu_mau.sql` (dữ liệu giả phủ đủ 23 bảng và các trạng thái biên). Ngày tháng tính theo `CURRENT_DATE` nên dữ liệu luôn khớp "hôm nay". Tài khoản Admin/GV mẫu dùng mật khẩu `TunaTest@2026` | Thư mục mới `tuna_server/tests/seed/`: 3 file SQL, `gen.js` + `content.js` (sinh lại `02_du_lieu_mau.sql`), `smoke.js` (chạy router thật trên CSDL đã nạp, từ chối CSDL không có chữ test/seed trong tên) |

Kiểm thử: nạp 00 → 01 → 02 vào CSDL trống (PostgreSQL 17, cổng 55432) không lỗi, đủ 23 bảng; `smoke.js` 26/26 (đăng nhập Admin/GV, GV chờ duyệt bị chặn, TKB theo lớp + lịch chung ngành-khóa, SV chờ duyệt không thấy lịch trường, bài hằng ngày theo lộ trình lấy từ ngân hàng không gọi AI, thẻ ghi nhớ, thư viện ẩn bản nháp, khóa chat, hạn mức token...). Không sửa code ứng dụng; QA 186/186.

### [04/12/2026 +07:00] Thêm chỉ mục cho lịch sử làm bài và nhật ký token (IDX1)

| Mã | Thay đổi | Nơi áp dụng |
|---|---|---|
| IDX1 | `idx_attempts_user_question ON quiz_answer_attempts (user_id, question_id)` dùng cho bài hằng ngày (đoạn đã nắm, bậc độ khó, lọc câu đã làm). `idx_token_logs_user_time ON ai_token_logs (user_id, created_at)` dùng cho kiểm tra hạn mức token mỗi lần gọi AI | Admin tự chạy `CREATE INDEX CONCURRENTLY` trên CSDL thật; đã xác nhận qua `pg_indexes`. Migration `ensurePerformanceIndexes` (`tuna_server/config/migrations.js`, gọi từ `server.js` và bộ QA) tạo cho CSDL mới, chỉ khi chưa có nên không đụng tới CSDL thật |

Kiểm thử: CSDL test trước đó chưa có chỉ mục; chạy QA (186/186) thì migration tạo đúng 2 chỉ mục, định nghĩa khớp bản trên CSDL thật; chạy lại không tạo thêm. EXPLAIN cho thấy cả 2 truy vấn dùng chỉ mục.

### [04/12/2026 +07:00] Form Quản lý Ngành trên điện thoại: nhãn đè nhau (UI-MJ1)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| UI-MJ1 | Hai hàng "Khóa tuyển sinh / Cấu trúc kỳ học" và "Thời gian đào tạo / Tổng tín chỉ" luôn chia đôi (`col-6`), nên trên màn hình hẹp nhãn "KHÓA TUYỂN SINH ÁP DỤNG *" đè lên "CẤU TRÚC KỲ HỌC" và "TỔNG SỐ TÍN CHỈ TỐT NGHIỆP *" tràn ra ngoài. Nay dưới 576px mỗi trường một dòng (`col-12 col-sm-6`); nhãn chuyển sang dạng khối (`d-block`) để `text-truncate` có tác dụng | `tuna_admin/src/admin/ManageMajors.jsx` |

Kiểm thử: thêm bước đo vị trí từng nhãn vào e2e Quản lý Ngành. Bản cũ trên mobile báo 2 nhãn tràn và 1 cặp nhãn đè nhau; bản mới 0 trên cả desktop và mobile. e2e 15/15; build và ESLint sạch.

### [04/12/2026 +07:00] Một ngành áp dụng nhiều khóa; hiển thị "Khóa 2023" (KH2)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| KH2 | Quản lý Ngành: ô "Khóa tuyển sinh áp dụng" nhận nhiều khóa cách nhau bằng dấu phẩy (VD `K22, K23, Khóa 2024`); trống hoặc có `ALL` là mọi khóa. Server giữ nguyên từng khóa như Admin nhập (Khung CTĐT cũ so khớp theo chuỗi), bỏ khóa trùng theo 2 chữ số, từ chối khóa không có số. Cột `faculty_majors.applied_cohort` được nới lên VARCHAR(255): migration tự chạy khi khởi động, chỉ khi cột còn ngắn hơn | `tuna_server/routes/major.routes.js`, `rules/facts.js` (`splitCohorts`, `isAllCohorts`), `tests/schema.sql` |
| KH2 | Bốn chỗ đọc khóa của ngành hiểu dạng danh sách: form hồ sơ sinh viên (`/users/profile-options`), Khung CTĐT và Thời khóa biểu (`/curriculum/meta-options`), kiểm tra khóa khi tạo/nhập lịch (`validateMajorAndCohort`) | `routes/users.routes.js`, `routes/curriculum.routes.js`, `routes/schedules.routes.js` |
| KH2 | Sửa lỗi có sẵn: khóa dạng "K23" (không có năm 4 chữ số) bị ghi năm nhập học là năm hiện tại trong `academic_cohorts`; nay là 2000 + 2 chữ số | `routes/major.routes.js` |
| KH2 | Hiển thị nhãn "Khóa 2023" thay vì "K23"; giá trị lưu không đổi. Mini App: nút chọn khóa, thẻ hồ sơ, cảnh báo lệch lớp. Admin: bảng và form Quản lý Ngành (có xem trước từng khóa, báo khóa sai ngay khi gõ), trang Sinh viên (cột lớp, cảnh báo, bộ lọc, gợi ý ô khóa). Lưu thành công thì tắt thông báo lỗi cũ | `tuna_zalo/src/services/cohort.js`, `src/pages/index/ProfileSection.jsx`, `tuna_admin/src/admin/cohort.js`, `ManageMajors.jsx`, `ManageUsers.jsx` |

Kiểm thử:
- Bộ QA 186/186 đạt. Thêm TC-KH08 đến TC-KH14; trên code cũ, 6 trong 7 test báo lỗi (test còn lại kiểm phân quyền).
- e2e Quản lý Ngành 13/13 trên desktop và mobile; e2e hồ sơ và lịch 16/16.
- Vòng bấm thử Admin: 1 lỗi 403 ở nút "Kiểm tra API". Đây là hạn mức token của tài khoản test đã dùng hết trong ngày, không liên quan thay đổi này.
- Build và ESLint sạch.

### [03/12/2026 +07:00] Bỏ bảng `library_texts` (DB2)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| DB2 | Bỏ việc ghi và xóa bản toàn văn học liệu vào `library_texts`; bảng này chỉ được ghi, không nơi nào đọc. Chữ học liệu vẫn lưu theo đoạn trong `chunk_texts`, thứ tự ở `doc_chunks`. Migration không tạo bảng này nữa | `tuna_server/routes/library.routes.js`, `config/migrations.js`, `utils/extractText.js` |

**Thứ tự triển khai:** deploy server trước, sau đó mới chạy `DROP TABLE IF EXISTS library_texts;` trên CSDL thật. Xóa bảng trước khi deploy thì bản server cũ vẫn ghi vào bảng, và việc tải học liệu sẽ lỗi.

Kiểm thử: đã xóa bảng trong CSDL test. QA 179/179; migration không tạo lại bảng; e2e học liệu Admin 5/5 (thay tệp, tách đoạn).

### [03/12/2026 +07:00] Rút gọn CSDL: xóa 4 bảng không dùng (DB1)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| DB1 | Xóa `curriculum_roadmap_templates`, `subject_learning_weights`, `faculty_broadcasts`, `admin_access_requests`. Không còn dòng code nào (server, Python, Mini App, Admin) đọc hay ghi các bảng này. Admin đã chạy `DROP TABLE` trên CSDL thật sau khi kiểm tra số dòng (0, 5, 0, 1; dữ liệu cũ đã được xuất ra trước) | `tuna_server/tests/schema.sql` |

Kiểm thử: xóa đúng 4 bảng này trong CSDL test (từ 28 còn 24 bảng) rồi chạy bộ QA 3 lần liên tiếp, đều đạt 179/179.

### [03/12/2026 +07:00] Bài hằng ngày theo lộ trình: học theo thứ tự chương, độ khó tăng dần (LT1, LT2)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| LT1 | `pickQuestions` thêm `mode: 'path'`. Đoạn "đã nắm" là đoạn sinh viên làm từ 3 câu trở lên và đúng ít nhất 2/3. Bài lấy câu từ đoạn đầu tiên chưa nắm trở đi, tối đa 3 câu mỗi đoạn, cộng 1 câu ôn từ đoạn đã nắm. Đoạn đang học thiếu câu thì sinh cho chính đoạn đó; bù câu không lấy từ chương sau. Nắm hết thì quay về ôn rải đều | `tuna_server/utils/questionBank.js` (`chunkMastery`, `planPath`, `pickQuestions`) |
| LT2 | `difficulty: 'auto'`: bắt đầu ở "Dễ". Chuỗi lượt làm gần nhất ở bậc hiện tại đủ 15 lượt và đúng từ 80% trở lên thì lên 1 bậc; từ 5 lượt trở lên mà đúng dưới 50% thì xuống 1 bậc. Mục tiêu học bổng (`goal=HocBong`) chỉ cần 10 lượt. API trả thêm `level` và `stats.path` | `tuna_server/utils/questionBank.js` (`suggestLevel`), `routes/questions.routes.js` |
| LT1, LT2 | Bài "Thử thách hôm nay" gửi `mode: 'path'`, `difficulty: 'auto'`, `goal`. Bỏ việc gán cứng "Nâng cao" cho mục tiêu học bổng. Nhiệm vụ lưu đúng bậc server chọn; nguồn ghi "đoạn x/y". Trang Tạo bài tự do (AI Hub) giữ nguyên | `tuna_zalo/src/pages/index/TasksSection.jsx`, `src/services/aiService.js` |

Kiểm thử:
- Bộ QA 179/179 đạt. Thêm TC-LT01 đến TC-LT09. Trên code cũ, 6 trong 9 test báo lỗi; 3 test còn lại kiểm tính tương thích với cách cũ và phân quyền.
- e2e Mini App 5/5: request đúng tham số; sinh viên mục tiêu học bổng ngày đầu nhận bậc "Dễ"; không sinh câu cho chương sau.
- Vòng bấm thử: 0 lỗi. Build và ESLint sạch.

### [03/12/2026 +07:00] Đổi giáo trình tốn ít token: giữ câu của đoạn sửa nhẹ, sinh câu theo nhu cầu (QB1, QB2)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| QB1 | Khi thay file học liệu, đoạn mới giống đoạn cũ bị bỏ từ 85% trở lên (Jaccard trên cụm 3 từ, không dùng AI) được nhận lại câu của đoạn cũ, đánh dấu `origin = 'carried'`. Chỉ chuyển khi đoạn cũ không còn tài liệu nào dùng và đoạn mới chưa có câu. Kết quả trả về trong `questionBank.carried` | `tuna_server/utils/questionBank.js` (`carryQuestions`, `syncDocument`) |
| QB1 | Cơ chế tự ngừng phát câu sai đáp án (từ 20 lượt trở lên, dưới 10% đúng) áp dụng cả cho câu `carried` | `tuna_server/routes/exams.routes.js` |
| QB2 | Tải lên hoặc thay file học liệu mặc định KHÔNG sinh sẵn câu; câu được sinh khi sinh viên học tới đoạn đó. Admin bật ô "Sinh sẵn câu hỏi ngay" (`pregenerate=true`) thì sinh nền như trước, chỉ cho đoạn mới | `tuna_server/routes/library.routes.js`, `tuna_admin/src/admin/ManageLibrary.jsx` |

Kiểm thử:
- Bộ QA 170/170 đạt. Thêm TC-QB22 đến TC-QB29: không sinh sẵn, sinh theo nhu cầu, sửa 1 từ (chuyển câu, 0 lượt AI), câu chuyển vẫn bị ngừng phát khi sai, đổi sang giáo trình khác hẳn, đoạn còn được tài liệu khác dùng.
- Trên code cũ, 7 trong 8 test mới báo lỗi. TC-QB13 và TC-QB16 nay bật `pregenerate` rõ ràng.
- e2e Admin 5/5: ô chọn mặc định tắt, không tràn trên desktop và mobile, form Sửa chỉ hiện ô chọn khi chọn tệp thay thế, server nhận cờ. Build và ESLint sạch.

### [03/12/2026 +07:00] "Lật thẻ" bị báo xong khi mới làm trắc nghiệm; nhãn "Đã xong" chữ trắng (FL1, FL2)

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| FL1 | Nhiệm vụ "Lật thẻ thuật ngữ" trên Trang chủ chỉ tính xong khi có dấu lật thẻ. Trước đây hàm kiểm tra tính cả 2 dấu do việc nộp trắc nghiệm ghi ra | `tuna_zalo/src/pages/index/HomeSection.jsx` (`checkTaskCompletion`) |
| FL2 | Nhãn "✓ Đã xong (+10 XP)" ở Thử thách hôm nay bỏ class `badge` của Bootstrap (ép chữ trắng, cấm xuống dòng), dùng Tailwind với chữ xanh đậm `#047857` trên nền xanh nhạt (tương phản 5.21:1). Dòng tiêu đề được xuống dòng để nhãn không bị cắt | `tuna_zalo/src/pages/index/TasksSection.jsx` |

Kiểm thử: dùng Chrome giả lập trạng thái "chỉ xong trắc nghiệm" và "xong cả hai" (4/4 đạt). Cùng kịch bản chạy trên code cũ thì tái hiện đúng 2 lỗi: thẻ báo Xong, chữ `rgb(255,255,255)` và nhãn bị cắt. Bộ QA 162/162 đạt; build, ESLint và vòng bấm thử sạch.

### [03/12/2026 +07:00] Sinh viên tự chọn khóa; ngành và khóa lấy từ CSDL (KH1)

Lý do: đọc khóa từ MSSV phụ thuộc quy ước mã của từng trường nên dễ sai. Sinh viên tự chọn ngành và khóa, Admin duyệt là bước xác nhận; dữ liệu lớp (Khung CTĐT, lịch) chỉ dùng để đối chiếu và cảnh báo.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| KH1 | CSDL: thêm cột `users.cohort VARCHAR(20)` (dạng "K23"). Migration tự chạy khi server khởi động | `tuna_server/config/migrations.js`, `tuna_server/tests/schema.sql` |
| KH1 | `/users/sync` bắt buộc khóa và chuẩn hóa ("2023" thành K23). Admin sửa được khóa (`PUT /users/:id`). Thêm API `GET /users/profile-options` trả ngành đang hoạt động và khóa theo từng ngành. `/library/majors` bỏ ngành đã khóa. Hồ sơ trả kèm `cohort` | `tuna_server/routes/users.routes.js`, `routes/library.routes.js`, `routes/student.routes.js` |
| KH1 | Lịch chung theo ngành và khóa sinh viên đã khai, sau khi được duyệt. Hồ sơ cũ chưa có khóa vẫn dùng ngành, khóa tra từ dữ liệu lớp nên không mất lịch | `tuna_server/rules/facts.js` (`ownScheduleFilter`, `normalizeCohort`), `routes/schedules.routes.js` |
| KH1 | Form Sửa hồ sơ: chọn khóa bằng nút (lọc theo ngành); ô tìm ngành khi có trên 5 ngành, danh sách cuộn bên trong. Không còn suy lớp từ MSSV. Lớp đã có dữ liệu mà lệch lựa chọn thì hiện cảnh báo kèm nút "Dùng ngành, khóa của lớp" | `tuna_zalo/src/pages/index/ProfileSection.jsx` |
| KH1 | Admin: hiện khóa cạnh lớp, sửa khóa trong form; cảnh báo khi chưa chọn khóa hoặc khóa khai khác khóa của lớp | `tuna_admin/src/admin/ManageUsers.jsx` |

Kiểm thử:
- Bộ QA 162/162 đạt, thêm TC-KH01 đến TC-KH07. Trên code cũ, 6 trong 7 test này báo lỗi.
- Kịch bản e2e 14/14 đạt.
- Vòng bấm thử Mini App và Admin: 0 lỗi. Build và ESLint sạch.

### [03/12/2026 +07:00] Lớp là gốc: ngành và khóa của sinh viên lấy theo lớp (CL1)

Triệu chứng: sinh viên khai lớp KTPM2311 (ngành này chưa có thời khóa biểu) nhưng chọn ngành "Hệ Thống Thông Tin", nên vẫn thấy lịch chung của HTTT K23. Thêm một lỗi giao diện: danh sách "Chuyên ngành" (ô chọn gốc của trình duyệt) tràn ra ngoài khung và che nút "Lưu hồ sơ".

Cách làm: lớp sinh hoạt quyết định ngành và khóa, tra từ dữ liệu Admin đã nhập (Khung CTĐT và lịch trường). Hệ thống không còn đoán khóa từ chữ số trong tên lớp và không còn tin ngành sinh viên tự khai.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| CL1 | `resolveClassInfo` tra lớp ra cặp (ngành, khóa). `cohortKey` chuẩn hóa khóa về 2 số cuối ("K23", "2023" đều thành 23). `ownScheduleFilter` (dùng chung cho Thời khóa biểu, hệ luật và WRR) chỉ hiện lịch ghi đúng lớp và lịch chung của đúng ngành, khóa của lớp. Lớp chưa có dữ liệu thì không nhận lịch chung nào | `tuna_server/rules/facts.js`, `tuna_server/routes/schedules.routes.js` (`/student-schedule` bỏ điều kiện riêng) |
| CL1 | Thêm API `GET /api/users/class-info` để sinh viên tra lớp. `GET /pending` trả `classKnown`, `classMajors`, `classCohorts`. Màn duyệt cảnh báo 3 trường hợp: lớp chưa có dữ liệu, lớp ở nhiều ngành hoặc khóa, ngành khai khác ngành của lớp | `tuna_server/routes/users.routes.js`, `tuna_admin/src/admin/ManageUsers.jsx` |
| CL1 | Form Sửa hồ sơ: gõ lớp thì app hiện "Lớp · ngành · khóa" và tự chọn ngành; lớp lạ thì hiện nhắc kiểm tra tên lớp. Ô chọn ngành đổi thành danh sách nằm trong modal. Modal được giới hạn chiều cao và cuộn được | `tuna_zalo/src/pages/index/ProfileSection.jsx` |

Kiểm thử:
- Bộ QA 155/155 đạt, thêm TC-CL01 đến TC-CL06. Trên code cũ, các test này báo lỗi.
- Kịch bản e2e đổi lớp 12/12 đạt: có bước gõ KTPM2311, tự chọn ngành, kiểm tra modal nằm gọn màn hình.
- Vòng bấm thử Mini App và Admin: 0 lỗi. Build và ESLint sạch. Không đổi cấu trúc DB.
- Lưu ý vận hành: lớp nào chưa có trong Khung CTĐT và chưa có lịch riêng thì không thấy lịch chung. Admin cần nhập lớp vào CTĐT; màn duyệt sẽ cảnh báo những lớp này.

### [03/12/2026 +07:00] Thời khóa biểu / lịch thi hiện sai lớp sau khi sinh viên đổi lớp, MSSV (SC1–SC4)

Triệu chứng: sinh viên đổi lớp, ví dụ từ HTTT2311 sang CNTT2311. Hồ sơ đã về "Chờ duyệt" nhưng Mini App vẫn hiện thời khóa biểu, lịch thi và "Nhiệm vụ hôm nay" của lớp cũ.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| SC1 | Lịch lưu trong máy (`user_custom_schedules`) bị xóa khi lưu hồ sơ, khi server báo chờ duyệt hoặc bị từ chối, khi đăng xuất. Khi Admin duyệt thì app tải lại lịch theo lớp mới. Trang chủ nạp lại ngay khi lịch lưu thay đổi. Tách hàm `syncStudentSchedules` và `clearScheduleCache` để dùng chung | `tuna_zalo/src/components/ScheduleModal.jsx`, `pages/index/ProfileSection.jsx`, `pages/index/HomeSection.jsx`, `services/session.js` |
| SC2 | Màn duyệt sinh viên cảnh báo khi lớp sinh viên khai đang có lịch hoặc chương trình đào tạo của ngành khác. Trường hợp này thường là đổi lớp nhưng quên đổi ngành, khiến sinh viên nhận lịch chung của ngành cũ. Admin vẫn duyệt được nhưng phải xác nhận | `tuna_server/routes/users.routes.js` (`GET /pending` trả `classMajors`), `tuna_admin/src/admin/ManageUsers.jsx` |
| SC3 | Hệ luật gợi ý chỉ dùng lịch sinh viên được phép xem: lịch cá nhân, và lịch trường khi hồ sơ đã duyệt và khớp ngành, khóa, lớp. Trước đây hệ luật lấy lịch của mọi lớp cùng ngành. Môn trọng tâm đã khóa trong ngày được chọn lại khi hồ sơ đổi | `tuna_server/rules/facts.js`, `tuna_zalo/src/services/dailyProgress.js` (`resetTodayFocus`), `ProfileSection.jsx` |
| SC4 | Lộ trình tự học WRR lấy danh sách môn và né trùng giờ theo lịch của đúng lớp sinh viên (đã duyệt) và lịch cá nhân. Trước đây WRR lấy lịch mọi lớp cùng ngành. Điều kiện lọc gom thành hàm dùng chung `ownScheduleFilter` cho hệ luật và WRR | `tuna_server/rules/facts.js`, `tuna_server/routes/schedules.routes.js` |

Kiểm thử:
- Bộ QA 149/149 đạt. Có 5 test mới: TC-UV01, TC-UV02, TC-RB06, TC-RB07, TC-RB08. Trên code cũ, TC-RB06, TC-RB07 và TC-RB08 báo lỗi.
- Kịch bản e2e đổi lớp (Chrome headless, DB test) 9/9 đạt.
- Vòng bấm thử các tab Mini App và trang Admin: 0 lỗi. Build và ESLint `no-undef` sạch.
- Không đổi cấu trúc DB.

### [03/12/2026 +07:00] Sửa lỗi "Thử thách hôm nay" bị mất khi chuyển trang (DQ1)

Triệu chứng: sinh viên bấm "Tạo ngay" và thấy câu hỏi. Chuyển sang trang khác rồi quay lại thì mục này báo "Chưa có bài tập hôm nay" và bắt tạo lại, làm tốn token AI.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| DQ1 | `GET /api/tasks` trả `dailyDate` dạng `YYYY-MM-DD` (`TO_CHAR`) thay vì đối tượng Date. Trước đây giá trị này được chuyển thành `"2026-12-02T17:00:00.000Z"` nên không khớp với ngày hôm nay mà client so sánh | `tuna_server/routes/tasks.routes.js` |
| DQ1 | Thêm test TC-DQ01: lưu bài daily, tải lại danh sách và kiểm tra `dailyDate` | `tuna_server/tests/qa.harness.js` |

Kiểm thử: bộ QA 144/144 đạt. Trên code cũ, TC-DQ01 báo lỗi, chứng tỏ test bắt đúng lỗi này. Không đổi CSDL, không sửa Mini App. Bài đã tạo trước đó sẽ tự hiện lại sau khi deploy server.

### [02/12/2026 23:30 +07:00] Dọn code dư thừa: nhóm an toàn và nhóm cần xem (DC1–DC19)

Đây là đợt dọn code không đổi hành vi, gồm khoảng 230 dòng và 4 file. Cách tìm code thừa:
- quét đồ thị import, export và file không ai dùng;
- chạy ESLint với luật `no-unused-vars` và `no-unreachable`;
- grep kiểm chứng từng mục trên cả 3 phần.

Các thư viện thừa (nhóm rủi ro cao) chưa gỡ, đang chờ quyết định.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| DC1 | Bỏ `import React` thừa. Vite đã tự chuyển JSX nên không cần import | 22 file `tuna_zalo/src`, 13 file `tuna_admin/src` |
| DC2–DC8 | Bỏ các import, biến và hàm không dùng: `HeroButton` (5 file), `setDaily`, `isProduction`, `rawText`, `nextToday`, `getHeaders`, prop `onBackToApp` | `AIHubSection`, `ChatSection`, `DocsSection`, `ProfileSection`, `StreakLeaderboardSection`, `TimelinePage`, `HomeSection`, `services/aiService.js`, `tuna_server/config/db.js`, `ManageAI.jsx`, `AdminLogin.jsx` |
| DC9 | Bỏ khối `todaySchedules` (67 dòng). Khối này được tính lại ở mỗi lần render nhưng kết quả không được dùng | `tuna_zalo/src/pages/index/HomeSection.jsx` |
| DC10–DC12 | Bỏ các state chỉ được ghi mà không được đọc: `isTimelineLoading`, `isConnected` (mỗi lần mất hoặc có kết nối lại làm màn hình Cộng đồng vẽ lại vô ích), `entryMode`. State `activeMenuData` được **giữ lại**: sau khi xóa, kiểm thử giao diện phát hiện trang Lịch của Admin báo lỗi `setActiveMenuData is not defined` vì còn 4 chỗ gọi mà lúc tìm (có phân biệt hoa thường) đã bỏ sót. Đã hoàn tác ngay mục này | `HomeSection.jsx`, `ChatSection.jsx`, `tuna_admin/src/admin/ManageSchedules.jsx` |
| DC13–DC15 | Xóa 4 file không được tham chiếu. `userHelper.js` của server thực ra là code Mini App chép nhầm, dùng `localStorage` và cú pháp ESM, nên nếu bị nạp thì server sẽ lỗi. Hai file trong `css` là file rỗng | `tuna_server/utils/userHelper.js`, `tuna_zalo/src/components/logo.jsx`, `tuna_zalo/src/css/app.config.ts`, `tuna_zalo/src/css/app.tsx` |
| DC16–DC17 | Bỏ các hàm không ai gọi: luồng đăng nhập Zalo cũ (`handleZaloLogin`, `loginWithCustomProfile`, đã được đăng nhập OTP thay thế) và `clearAllTasksFromDB` | `tuna_zalo/src/services/authService.js`, `tuna_zalo/src/services/aiService.js` |
| DC18 | Bỏ 2 dòng `console.log` in ra ở mỗi lần gọi AI. Giữ lại `console.warn` khi gọi lỗi | `tuna_server/utils/gemini.js` |
| DC19 | `targetLang` không bao giờ đổi giá trị, nên chuyển từ state sang hằng số | `tuna_zalo/src/pages/index/AIHubSection.jsx` |

**Kiểm thử:**
- Bộ kiểm thử API đạt 143/143 sau mỗi đợt.
- Build Mini App và Admin đều đạt.
- `node --check` cho server đạt.
- Không còn tham chiếu nào tới các file và hàm đã xóa.
- ESLint `no-undef` trên cả 3 phần: 0 lỗi. Đã thử với bản có lỗi để chắc công cụ bắt được.
- Duyệt giao diện tự động 5 tab Mini App và 9 trang Admin: không có lỗi JS hay lỗi HTTP do thay đổi này. Lỗi 500 ở nút "Kiểm tra API" là do môi trường thử không có khóa Gemini.

### [2026-12-02 22:30 +07:00] Kiểm thử cuối: tin bị admin xóa biến mất ngay trên Mini App (CM1)

Kiểm thử lần cuối trên CSDL kiểm thử, dữ liệu giả:
- 143/143 test API đạt; Mini App và Admin build không lỗi.
- Đối chiếu 101 lời gọi API phía client với 194 route của server: không có lời gọi nào trả 404.
- Duyệt từng tab Mini App bằng trình duyệt không giao diện: không có lỗi HTTP, lỗi JS hay tràn ngang.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| CM1 | **Tin bị admin xóa vẫn hiện trên máy sinh viên.** Khi admin xóa tin (xóa lẻ, xóa nhiều, hoặc xóa kèm cảnh cáo hay khóa), server phát sự kiện `message_deleted`, nhưng Mini App không lắng nghe sự kiện này. Nay tin bị gỡ khỏi danh sách ngay, đồng thời đóng menu thao tác và ảnh xem trước của tin đó nếu đang mở | `tuna_zalo/src/pages/index/ChatSection.jsx` |

### [2026-12-02 21:09 +07:00] Ngân hàng câu hỏi theo tài liệu, cập nhật khi đổi tài liệu, cố vấn học tập dựa trên luật (Q1, Q2, RB-1–RB-5)

Theo yêu cầu: câu hỏi tạo từ tài liệu của admin hoặc sinh viên được lưu vào CSDL; người khác có tài liệu giống thì lấy từ CSDL thay vì gọi AI; khi tài liệu A đổi thành B thì câu hỏi được cập nhật. Kèm hệ thống dựa trên luật (theo bài "Rule-based system in AI") để chọn môn học mỗi ngày và giải thích lý do.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| Q1-1 | **Ngân hàng câu theo đoạn:** server chuẩn hóa chữ (mã dấu Unicode, khoảng trắng, số trang, dòng đầu/chân trang lặp lại), cắt tài liệu thành các đoạn khoảng 2.000 ký tự theo nội dung (chèn thêm một chương không làm đổi các đoạn khác) và lấy mã băm SHA-256 từng đoạn. Câu hỏi gắn với mã đoạn, không gắn với cả tài liệu | `tuna_server/utils/chunker.js` (mới), `utils/questionBank.js` (mới), `config/migrations.js` |
| Q1-2 | **API `POST /api/questions/from-document`** (cần đăng nhập, 15 lần/phút): nhận `docId` (tài liệu đã lưu của chính mình), `libraryId` (học liệu đã công khai) hoặc `content`; `kind` = quiz/flashcard; 1–20 câu. Chỉ gọi AI khi cả tài liệu không còn đủ câu chưa làm; mỗi đoạn tối đa 15 câu; không lặp câu người đó đã làm. Hai người gửi cùng lúc chỉ tốn 1 lượt AI (khóa theo tài liệu và theo đoạn) | `routes/questions.routes.js` (mới), `server.js`, `utils/aiQuota.js` (mới, tách từ `ai.routes.js`) |
| Q1-3 | **Bịt rò rỉ tài liệu riêng:** trước đây mọi bài sinh viên tạo từ tài liệu riêng được tự động chép vào ngân hàng chung theo môn, gắn nhãn "đã kiểm duyệt", nên người khác nhận được câu từ tài liệu riêng đó. Đã bỏ. Bài theo môn (thử thách hằng ngày, ngân hàng theo môn) chỉ lấy câu từ học liệu công khai hoặc câu cũ | `routes/tasks.routes.js`, `routes/ai.routes.js` |
| Q1-4 | Câu do AI sinh không còn được gắn `is_verified = TRUE`. Câu có từ 20 lượt làm mà dưới 10% đúng được tự ngừng phát (nghi sai đáp án) | `routes/ai.routes.js`, `routes/exams.routes.js` |
| Q1-5 | AI Hub (trắc nghiệm, thẻ ghi nhớ, "Tạo thêm") và "Tạo ngay" ở trang Bài tập dùng API mới. Server chưa cập nhật thì app tự quay về cách cũ | `tuna_zalo/src/services/aiService.js`, `AIHubSection.jsx`, `TasksSection.jsx` |
| Q2-1 | **Admin tải hoặc thay file học liệu:** server tự trích chữ (PDF, DOCX, TXT), so danh sách đoạn cũ và mới: đoạn không đổi giữ nguyên câu, chỉ sinh sẵn câu cho đoạn mới (chạy nền). Câu cũ không bị xóa, chỉ không còn phát cho học liệu mới; ai còn giữ bản cũ vẫn dùng được. Ẩn/hiện học liệu cập nhật quyền dùng câu; xóa học liệu gỡ liên kết đoạn | `routes/library.routes.js`, `utils/extractText.js` (mới), `package.json` (thêm `pdf-parse`, `mammoth`) |
| Q2-2 | Sinh viên xóa tài liệu đã lưu thì gỡ liên kết đoạn của tài liệu đó | `routes/documents.routes.js` |
| RB-1 | **Cơ sở tri thức:** 6 luật "NẾU … THÌ …": sắp thi trong 7 ngày (ưu tiên 100), chuỗi sắp mất sau 20 giờ (90), tỉ lệ đúng dưới 50% từ 10 câu trong 14 ngày (80), hôm nay có tiết (60), 7 ngày chưa ôn (50), xoay vòng khi không luật nào khớp. Thêm/sửa luật chỉ sửa một file | `tuna_server/rules/studyRules.js` (mới) |
| RB-2 | **Bộ nhớ làm việc:** gom sự kiện từ lịch học/lịch thi, lượt làm bài, chuỗi ngày. Bài hằng ngày và AI Hub nay ghi từng câu đã làm (kèm mã câu) nên luật có số liệu thật | `rules/facts.js` (mới), `routes/exams.routes.js` (nhận nhiều câu một lần) |
| RB-3 | **Bộ suy diễn:** suy diễn tiến, giải quyết xung đột theo ưu tiên → độ cụ thể → thứ tự khai báo; mỗi gợi ý kèm câu "Vì sao". API `POST /api/student/recommendations` | `rules/engine.js` (mới), `routes/student.routes.js` |
| RB-4 | Lịch tự học WRR nhận số câu đã làm/đúng thật và trọng số môn theo luật (trước đây luôn gửi 0); khi dịch vụ Python không chạy, lịch dự phòng chia theo trọng số đó | `routes/schedules.routes.js` |
| RB-5 | **Trang chủ:** nhiệm vụ 1 và 2 lấy môn theo luật, có dòng "Vì sao: …" (ví dụ "Còn 3 ngày nữa thi môn Mạng máy tính"). Môn chọn giữ nguyên trong ngày và trang Bài tập dùng cùng môn đó. Nhiệm vụ 3 (đọc tài liệu) chỉ xong khi mở trang Tài liệu, trước đây luôn hiện đã xong | `tuna_zalo/src/pages/index/HomeSection.jsx`, `TasksSection.jsx`, `DocsSection.jsx` |

Lưu ý triển khai: chạy `npm install` cho `tuna_server` (2 gói mới); bảng mới được tạo khi server khởi động. Câu hỏi cũ chưa biết nguồn gốc nên vẫn coi là công khai. Học liệu đã tải lên trước đợt này chưa có chữ trong CSDL; cần tải lại file (Sửa → chọn file) để sinh ngân hàng câu.

Kiểm tra:
- `npm run test:qa`: 143/143 Pass (thêm TC-QB01–QB21 với AI giả, TC-RB01–RB05). Có ca hai người gửi cùng tài liệu cùng lúc (ban đầu tốn 2 lượt AI, đã sửa bằng khóa theo tài liệu), đổi A thành B, IDOR, tài liệu riêng không lọt ra ngân hàng chung.
- Bản build Mini App đạt; chụp Trang chủ với API giả: nhiệm vụ 1 "Ôn tập trắc nghiệm Mạng máy tính — Vì sao: Còn 3 ngày nữa thi…", nhiệm vụ 3 chuyển "Đã hoàn thành" sau khi mở Tài liệu.

### [2026-12-02 16:55 +07:00] AI Hub không còn hiện bài "Thử thách hôm nay" (H1, H2)

Mỗi lần bấm "Tạo ngay" ở trang Bài tập, Lịch sử tác vụ của AI Hub có thêm 1 trắc nghiệm và 1 thẻ ghi nhớ, nên danh sách dài ra mỗi ngày.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| H1 | Lịch sử tác vụ và số "tác vụ đã tạo" ở AI Hub chỉ tính những gì sinh viên tự tạo trong AI Hub. Bài thử thách hằng ngày (cờ `isDaily`; dữ liệu cũ nhận theo tên `[Hôm nay]` / `[Thuật ngữ]`) chỉ nằm ở trang Bài tập. Không xóa dữ liệu nào | `tuna_zalo/src/pages/index/AIHubSection.jsx` |
| H2 | "Dọn dẹp lịch sử" ở AI Hub không còn xóa bài thử thách hôm nay khỏi server | `AIHubSection.jsx` |

Kiểm tra: dữ liệu giả gồm 4 bài hằng ngày (2 có cờ, 2 dữ liệu cũ) và 1 tác vụ tự tạo cho ra "Lịch sử tác vụ (1)". Dọn lịch sử chỉ gửi `DELETE /api/tasks/task_own_1`.

### [2026-12-02 16:25 +07:00] Thông báo dạng ngăn trượt, hộp xác nhận riêng cho iOS, sửa logic chuông, tối ưu iPhone đời cũ

Kiểm tra giao diện thông báo và phần iOS theo yêu cầu, kèm logic chuông thông báo và việc iPhone đời cũ khó vào app.

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| NT-1 | **Sửa icon thông báo:** trước đây mọi tin đều hiện cái chuông vì component vẽ cứng `bi-bell`. Nay hiện đúng icon và màu theo loại (lửa: nhắc chuỗi, cúp: đã giữ chuỗi, sách: học liệu) | `tuna_zalo/src/components/NotificationModal.jsx` |
| NT-2 | **Thông báo thành ngăn trượt từ dưới lên,** cùng kiểu với bảng đổi ảnh đại diện: thanh kéo, tiêu đề "Thông báo", chấm cam cho tin chưa đọc, nút "Đánh dấu đã đọc", chừa thanh vuốt Home, chữ 13–18px | `NotificationModal.jsx` |
| NT-3 | Bấm làm mới không còn nháy (giữ danh sách); lần tải đầu hiện khung chờ; lỗi mạng hiện "Chưa tải được thông báo" kèm nút Thử lại; bỏ hiệu ứng hover | `NotificationModal.jsx` |
| IOS-1 | **Hộp xác nhận theo giao diện app** thay cho `window.confirm`/`alert`, vốn hiện tên miền làm tiêu đề trong Zalo iOS: xóa thông báo, xóa tiết học, dọn lịch sử AI, xóa tài liệu, bỏ lưu bài tập, xóa ca học, thông báo tài khoản bị vô hiệu hóa | `components/ConfirmSheet.jsx` (mới), `layout.jsx`, `ScheduleModal.jsx`, `AIHubSection.jsx`, `DocsSection.jsx`, `TasksSection.jsx`, `TimelinePage.jsx`, `ProfileSection.jsx` |
| IOS-2 | Khung app dùng `100dvh` (máy cũ dùng `100vh`), không bị che đáy khi bàn phím hoặc thanh hệ thống đổi | `layout.jsx`, `css/app.scss` |
| B1 | **Bấm thông báo học liệu bị đưa về Trang chủ:** Layout đặt "library" làm tab (không tồn tại). Nay dùng bộ điều hướng chung nên mở đúng Kho học liệu | `layout.jsx`, `pages/index/index.jsx` |
| B2 | **Nhắc giữ chuỗi sai:** đọc `users.last_active_date` (mặc định là ngày tạo tài khoản) và ngày UTC, nên tài khoản mới bị báo "đã hoàn thành", còn 0h–7h sáng báo sai ngày. Nay đọc `streak_logs` theo giờ VN, cùng căn cứ với điểm danh; tách 3 trường hợp: đã giữ chuỗi / chuỗi sắp mất / bắt đầu chuỗi mới | `tuna_server/routes/student.routes.js`, `config/streak.js` (mới), `routes/streak.routes.js` |
| B3 | Lời nhắc ghi "+20 XP" trong khi thực tế cộng 10. Nay lấy từ hằng số dùng chung | `config/streak.js`, `student.routes.js` |
| B4 | "Học liệu mới" luôn là 2 bài mới nhất dù đăng từ lâu, nên ai cũng có 2 tin chưa đọc. Nay chỉ báo bài công khai trong 14 ngày gần đây (tối đa 3) | `student.routes.js` |
| B5 | **Back thoát hẳn Mini App sau khi bấm một thông báo:** đóng ngăn rồi mở ngay trang đích làm lịch sử lệch một bước (lỗi có từ trước, cũng xảy ra với tab Bài tập). Nay lớp mới chờ lần lùi của lớp cũ xong rồi mới thêm mục lịch sử. Số chuông cũng tự cập nhật sau khi làm xong nhiệm vụ và khi quay lại app | `services/backStack.js`, `NotificationModal.jsx` |
| OLD-1 | **Bỏ stylesheet icon tải từ cdn.jsdelivr.net** (icon đã đóng gói sẵn). File này chặn hiển thị trang tới khi tải xong; mạng yếu thì máy cũ đứng ở màn trắng | `tuna_zalo/index.html` |
| OLD-2 | **Tách các tab nặng ra file riêng:** file JS lúc mở app giảm từ 531KB còn 286KB (+42KB dùng chung); các tab được tải sẵn ngầm 2 giây sau khi vào app; mất mạng khi mở tab thì hiện nút Thử lại thay vì trắng màn | `services/lazyPage.jsx` (mới), `pages/index/index.jsx` |
| OLD-3 | Thanh điều hướng đáy bỏ hiệu ứng làm mờ nền (`backdrop-blur`), vốn tốn GPU mỗi lần cuộn trên máy cũ; nền trắng đặc gần như không khác về hình. Bỏ ảnh logo 666KB không được dùng khỏi gói build | `components/BottomBar.jsx`, `layout.jsx` |

Kiểm tra:
- `npm run test:qa`: 116/116 Pass (thêm TC-NT01–NT07; TC-R15 bổ sung dữ liệu "hôm qua có học").
- Bản build qua trình phân tích cú pháp chuẩn ES2017 (iOS 11 trở lên): đạt.
- Chụp trên khung 375×667 (iPhone 8/SE) với API giả: icon đúng, hộp xác nhận, Back đóng hộp xác nhận, bấm học liệu mở Kho học liệu rồi Back vẫn ở trong app, trạng thái trống, trạng thái lỗi mạng.
- Chưa thử trên iPhone thật.

### [2026-12-02 14:10 +07:00] Giữ phiên đăng nhập: tự gia hạn, hết phiên thì về màn đăng nhập (S-1, S-2)

Câu hỏi "mỗi lần đăng nhập đều phải nhập OTP". Thực tế app đã giữ phiên 30 ngày, nhưng token không tự gia hạn nên người dùng hằng ngày vẫn bị đăng xuất sau 30 ngày; khi token hết hạn app chỉ báo lỗi ở từng chức năng và người dùng phải tự đăng xuất. OTP email vẫn giữ cho lần đăng nhập đầu (xác minh đúng sinh viên trường).

| Mã | Thay đổi | File thay đổi |
|---|---|---|
| S-1 | **Tự gia hạn phiên:** sinh viên gọi API khi token còn dưới 7 ngày thì server trả kèm token mới 30 ngày ở header `X-Renewed-Token` (CORS cho phép đọc); app tự lưu. Người mở app ít nhất 1 lần/tháng không phải nhập lại OTP. Không gia hạn cho token giảng viên/admin hoặc token có role không khớp CSDL | `tuna_server/middlewares/auth.js`, `routes/auth.routes.js`, `server.js`, `tuna_zalo/src/config.js` |
| S-2 | **Hết phiên thì về màn đăng nhập:** token hết hạn/sai chữ ký/tài khoản đã xóa trả **401** kèm `code: SESSION_EXPIRED` (trước đây 403, trùng với "không có quyền"). App nhận 401 cho token đang dùng thì dọn phiên, tải lại và hiện màn đăng nhập có sẵn email/MSSV/họ tên cùng lời nhắc màu vàng. Gom phần dọn phiên của Đăng xuất và Hết phiên vào `services/session.js` | `middlewares/auth.js`, `tuna_zalo/src/services/session.js` (mới), `pages/index/index.jsx`, `ProfileSection.jsx`, `friendlyError.js`, `TasksSection.jsx` |

Kiểm tra: `npm run test:qa` cho 109/109 Pass (thêm TC-SS01–SS07; TC-Z02 nay mong đợi 401); thử trên trình duyệt với API giả: token được thay khi server gia hạn, gặp 401 thì về màn đăng nhập có điền sẵn email, dữ liệu phiên và số liệu tạm đã xóa, thông tin ghi nhớ giữ lại.

### [2026-12-02 13:45 +07:00] Sinh viên tự đổi ảnh đại diện (A1–A5)

Theo yêu cầu: thêm chức năng đổi avatar trong Mini App, **không** đồng bộ ảnh sang trang Admin.

| Mã | Hạng mục | File thay đổi |
|---|---|---|
| A1 | Hồ sơ của tôi: ảnh đại diện có nút 📷, bấm mở bảng "Chọn ảnh từ máy / Dùng ảnh mặc định / Hủy"; xem trước tròn, "Chọn ảnh khác" hoặc "Lưu ảnh"; ảnh cắt vuông giữa, thu về 256×256 JPEG (~3–40KB), tự xoay theo EXIF; đóng bằng Back/Esc | `tuna_zalo/src/pages/index/ProfileSection.jsx`, `tuna_zalo/src/services/avatar.js` (mới) |
| A2 | Ảnh mới hiện ngay ở Header và Bảng xếp hạng (ProfileSection nay gọi `onUserUpdated`, trước đây prop này bị bỏ qua) | `components/layout.jsx`, `StreakLeaderboardSection.jsx`, `ProfileSection.jsx` |
| A3 | API: `PUT /api/users/me/avatar` (chỉ đổi ảnh của chính mình; JPEG/PNG/WebP nhận diện theo nội dung file; ≤ 300KB; 10 lần/giờ), `DELETE /api/users/me/avatar`, `GET /api/users/avatar/:id` (nosniff, lưu đệm lâu theo `?v=`) | `tuna_server/routes/users.routes.js` |
| A4 | Ảnh lưu trong bảng `user_avatars` (tự tạo khi khởi động); `users.avatar_version` đánh dấu phiên bản. Cột `users.avatar` mà trang Admin đọc **không bị thay đổi** | `tuna_server/config/migrations.js` (mới), `server.js`, `streak.routes.js`, `student.routes.js` |
| A5 | 10 test case TC-AV01–AV10 (đổi ảnh, tải ảnh, ảnh giả SVG đổi đuôi, quá 300KB, không đăng nhập, IDOR, bảng xếp hạng, Admin không nhận ảnh, xóa ảnh) | `tuna_server/tests/qa.harness.js` |

Kiểm tra: `npm run test:qa` cho 102/102 Pass; build Mini App thành công; chụp bảng đổi ảnh, bản xem trước và Header sau khi lưu ở 375px; nút Back đóng bảng. Không sửa file nào của `tuna_admin`.

### [2026-12-02 13:20 +07:00] Khôi phục chức năng bị mất và hoàn chỉnh logic (R1–R6)

Đối chiếu mọi lời gọi API của Mini App và Admin với các route ở server, tìm ra 3 chức năng đang hỏng hoàn toàn và vài chỗ logic còn dở. Không thêm chức năng mới ngoài phạm vi các chức năng đã có.

| Mã | Lỗi | Cách sửa | File thay đổi |
|---|---|---|---|
| R1 | Admin › "Xếp Lịch Mới" luôn báo "Chưa có học phần nào…", không tạo được lịch | Khôi phục `GET /schedules/available-subjects` (bị mất ở commit `89f1a43`), chỉ admin dùng; ô chọn môn ghi chú "đã xếp lịch" | `tuna_server/routes/schedules.routes.js`, `tuna_admin/src/admin/ManageSchedules.jsx` |
| R2 | Admin › "Nhập Excel TKB" lỗi 404 | Khôi phục `POST /schedules/admin/upload-excel`: đọc và kiểm tra toàn bộ file trước; ghi đè và nạp trong **một transaction** (bản cũ xóa trước rồi mới nạp, lỗi giữa chừng là mất dữ liệu); dòng sai bị bỏ qua và báo theo số dòng (bản cũ tự điền phòng C201, ngày hôm nay); giới hạn file 10MB, chỉ .xlsx/.xls | `schedules.routes.js` |
| R3 | App › Thư viện số: mở bộ câu hỏi luôn báo "Không tải được chi tiết bộ câu hỏi!" | Thêm `GET /exams/:id` cho sinh viên đã đăng nhập, chỉ trả đề đã xuất bản; app gọi API này kèm token | `tuna_server/routes/exams.routes.js`, `tuna_zalo/src/components/LibraryModal.jsx` |
| R4 | Chuông thông báo lúc nào cũng có chấm cam (số chưa đọc gán cứng = 1); danh sách "đã đọc" dùng chung mọi tài khoản trên máy; API thông báo nhận `?userId=` của bất kỳ ai | Tải thông báo ngay khi vào app và báo đúng số chưa đọc; danh sách đã đọc/đã xóa lưu riêng theo tài khoản; API lấy người dùng từ token | `NotificationModal.jsx`, `layout.jsx`, `tuna_server/routes/student.routes.js` |
| R5 | Bảng thời khóa biểu ghi "Thứ 8" cho Chủ nhật; không lọc được theo loại lịch dù state và API đã có | Hiển thị "CN"; nhóm nút lọc Tất cả / Lý thuyết / Thực hành / Lịch thi | `ManageSchedules.jsx` |
| R6 | `AutoScheduleModal.jsx` không được dùng ở đâu, lại gọi 2 API không tồn tại | Xóa file | `tuna_admin/src/admin/components/AutoScheduleModal.jsx` (xóa) |

Kiểm tra: `npm run test:qa` cho 92/92 Pass (thêm TC-R01–R16, gồm trường hợp ghi đè lỗi giữa chừng phải giữ nguyên dữ liệu cũ); build Mini App và Admin thành công; chụp hộp thoại "Xếp Lịch Mới" có danh sách môn.

### [2026-12-02 12:55 +07:00] Admin sửa được thời khóa biểu (ngày, tiết, phòng, giảng viên, loại lịch) (S1–S6)

Báo lỗi: trang "Thời khóa biểu & Thi" không sửa được tiết, phòng... Server đã có API sửa nhưng trang admin chưa có nút Sửa.

| Mã | Lỗi | Cách sửa | File thay đổi |
|---|---|---|---|
| S1 | Không có nút Sửa, hộp thoại luôn mở ở chế độ "Xếp lịch mới" | Nút ✏️ ở cột Thao tác, bấm vào dòng cũng mở; hộp thoại "Sửa lịch" điền sẵn dữ liệu; môn học chỉ xem (giữ theo Khung CTĐT); nút "Lưu thay đổi" có khóa chống bấm trùng | `tuna_admin/src/admin/ManageSchedules.jsx` |
| S2 | Bảng chỉ hiện 8 dòng nhưng không có nút chuyển trang, các tiết sau bị ẩn | Thanh "Trước / 1 2 … / Sau" và dòng "Hiển thị 1–8 / N" | `ManageSchedules.jsx` |
| S3 | Không chọn được loại lịch, mọi lịch đều là "Lý thuyết" | Ô Loại lịch (Lý thuyết / Thực hành / Lịch thi) và Ghi chú; nhãn trong bảng có màu riêng theo loại | `ManageSchedules.jsx` |
| S4 | API tạo và sửa không kiểm tra dữ liệu; sửa id không tồn tại vẫn báo thành công | `validateScheduleInput`: ngày có thật, tiết 1–12 và tiết bắt đầu ≤ tiết kết thúc, phòng bắt buộc, loại hợp lệ; "Thứ" tính theo UTC; id sai → 400, không tìm thấy → 404 | `tuna_server/routes/schedules.routes.js` |
| S5 | Lưu được lịch trùng phòng hoặc trùng giảng viên | Cùng ngày, tiết chồng nhau, trùng phòng hoặc giảng viên → 409 kèm tên môn bị trùng (bỏ qua chính lịch đang sửa và giảng viên để trống) | `schedules.routes.js` |
| S6 | Xóa lỗi thì không hiện thông báo gì | Thông báo xóa thành công hoặc lỗi; xóa id không tồn tại → 404 | `ManageSchedules.jsx`, `schedules.routes.js` |

Kiểm tra: `npm run test:qa` cho 76/76 Pass (thêm TC-SC01–SC12); build Admin thành công; chụp bảng có phân trang và hộp thoại Sửa lịch ở bề rộng 1440px và 390px.

### [2026-12-02 12:27 +07:00] Kiểm thử QA & vá lỗ hổng: lộ thông tin, kiểm tra đầu vào, chống bấm trùng (P1–P10)

Kiểm thử 58 kịch bản trên CSDL kiểm thử riêng với dữ liệu giả. Kết quả trước khi vá: 47 Pass, 11 Fail. Không có lỗi vượt quyền, SQL Injection hay XSS. Sau khi vá: **64/64 Pass**, bao gồm 6 kịch bản mới để kiểm tra các bản vá.

| Mã | Lỗi (TC) | Cách sửa | File thay đổi |
|---|---|---|---|
| P1 | Gửi OTP khi chưa cấu hình email vẫn tạo tài khoản rác (TC-A03) | Kiểm tra cấu hình email trước khi ghi user/OTP | `tuna_server/routes/auth.routes.js` |
| P2 | Họ tên dài 5.000 ký tự gây lỗi 500 (TC-E01) | `cleanText`: bỏ thẻ HTML, cắt theo độ dài cột (tên 100, MSSV 30, lớp 50, khoa 100) ở `verify-otp` và `users/sync` | `utils/validate.js` (mới), `auth.routes.js`, `users.routes.js` |
| P3 | Token của tài khoản đã xoá gây 500 và lộ lỗi khóa ngoại (TC-Z10) | `requireUser` kiểm tra tài khoản còn tồn tại, nếu không thì trả 401 | `tuna_server/middlewares/auth.js` |
| P4 | Khách tra được họ tên, MSSV, lớp, khoa theo email (TC-I07) | Bắt buộc đăng nhập. Người khác chỉ thấy tên, vai trò và thống kê, chỉ tra theo id số | `tuna_server/routes/student.routes.js` |
| P5 | Khách xem được lý do khóa/cảnh cáo của người khác (TC-I08) | Bắt buộc đăng nhập, chỉ chính chủ hoặc admin xem. App gửi kèm token | `community.routes.js`, `tuna_zalo/.../ChatSection.jsx` |
| P6 | Bảng xếp hạng lộ MSSV của mọi người (TC-L05) | MSSV người khác được che (`SV**01`), thêm cờ `is_me`. App gửi kèm token để nhận ra chính mình | `streak.routes.js`, `tuna_zalo/.../StreakLeaderboardSection.jsx` |
| P7 | Ngày `2026-13-45` gây 500 (TC-E02) | `isValidDate` kiểm tra ngày có thật, trả 400 | `utils/validate.js`, `timelines.routes.js` |
| P8 | 72 chỗ trả nguyên câu lỗi PostgreSQL/thư viện về client (TC-L03, L04) | `publicError` chỉ giữ câu tiếng Việt do code tự ném ra; lỗi sai kiểu dữ liệu (22P02…) trả 400; chi tiết chỉ ghi log | `utils/publicError.js` (mới), 14 file `routes/*.js` |
| P9 | Thêm cùng ca tự học 3 lần đồng thời tạo 3 bản ghi (TC-C05); gửi 6 tin trong 1 giây đều lưu hết (TC-C06) | Khóa theo người dùng trong transaction (`pg_advisory_xact_lock`) và trả lại bản ghi trùng; chat thêm giới hạn 5 tin / 10 giây | `timelines.routes.js`, `community.routes.js` |
| P10 | Chưa có bộ test chạy lại được | `npm run test:qa` (node:test, 64 TC). Chỉ chạy khi tên CSDL chứa "test", không nạp `.env` | `tuna_server/tests/` (mới), `package.json` |

Kiểm tra: `npm run test:qa` cho 64/64 Pass, kể cả khi chạy trên CSDL trống (tự dựng bảng từ `tests/schema.sql`); `node --check` tất cả route; build Mini App thành công.

### [2026-12-02 11:58 +07:00] Bản sắc riêng "đường và nút" từ logo TUNA, đồng bộ mọi trang (N1–N8)

Đợt M bám ảnh mẫu quá sát. Đợt này lấy ngôn ngữ thiết kế từ chính logo TUNA (vòng quỹ đạo, các nút nối bằng đường, mũi tên cam đi lên): xanh `#0045ce` là màu chính, cam `#f59e0b → #f97316` là màu nhấn. Không đổi API, cơ sở dữ liệu hay hàm xử lý.

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| N1 | Header: avatar có vòng tiến độ cam (số nhiệm vụ đã xong hôm nay, ví dụ 1/3); chuông tròn, chấm cam khi có thông báo | `components/Header.jsx`, `components/layout.jsx` | Thay chuông ô vuông giống ảnh mẫu; cho thấy tiến độ ngay trên đầu |
| N2 | Thẻ "Lộ trình hôm nay": đường ngang có các nút theo giờ (ca học + tự học), xong = xanh, sắp tới = cam, nút đích cờ cam; nút hiện lần lượt khi mở trang. Lướt xuống thì thẻ thu thành thanh nhỏ dính dưới header (chấm tiến độ + ca kế tiếp), chạm để cuộn lên | `pages/index/HomeSection.jsx`, `css/app.scss` | Thay thẻ xếp chồng giống ảnh mẫu; theo yêu cầu có chuyển động khi lướt xem lịch |
| N3 | Ô chức năng nền màu nhạt, icon 2 tông; nút bút nhỏ ở góc để tuỳ chỉnh; "Tất cả ›" mở bảng 9 chức năng; tiêu đề khối có nút cam phía trước | `HomeSection.jsx`, `app.scss` | Thay icon bóng 3D và hàng nút giống ảnh mẫu |
| N4 | "Sắp tới": trục dọc chia theo ngày, mỗi ca là một nút màu theo loại (học / trực tuyến / thi) | `HomeSection.jsx`, `app.scss` | Thay thẻ 2 cột giống ảnh mẫu |
| N5 | Thanh dưới nổi (cách mép 12px, bo tròn, có bóng); tab đang chọn: icon xanh + chấm cam | `components/BottomBar.jsx` | Thay vòng tròn phát sáng giống ảnh mẫu |
| N6 | Thành phần `PageHero` (dải xanh có họa tiết quỹ đạo, tiêu đề, số liệu, nút); áp cho AI Hub, Tài liệu, Cộng đồng, Hồ sơ, Bài tập, Lịch trình, Thành tích. Lịch trình bỏ gradient Google-blue riêng, Thành tích bỏ gradient cam → tím riêng; nút "Tối ưu lộ trình" màu cam | `components/PageHero.jsx` (mới), 7 file trong `pages/index/` | Các trang trước đây mỗi trang một kiểu header |
| N7 | Thành phần `ScreenBar` cho màn toàn màn hình: Thời khóa biểu, Thư viện số, Lộ trình học tập (khảo sát), đọc tài liệu, kết quả AI; màn làm bài tập đổi sang cùng nền | `components/ScreenBar.jsx` (mới), `ScheduleModal.jsx`, `LibraryModal.jsx`, `AcademicSurveyModal.jsx`, `DocsSection.jsx`, `AIHubSection.jsx`, `TasksSection.jsx` | Đồng bộ thanh trên, đều có nút ← và chừa chỗ cụm "… ✕" của Zalo |
| N8 | Lớp dùng chung `.btn-tuna`, `.btn-accent`, `.chip-tuna`, `.card-soft`, `.section-title`, `.tile-soft`; hình `EmptyPath` (3 nút nối) cho trạng thái trống; nút "Làm ngay" màu cam | `app.scss`, `PageHero.jsx`, `HomeSection.jsx`, `DocsSection.jsx`, `AIHubSection.jsx` | Thay các kiểu nút và thẻ trước đây mỗi chỗ một kiểu |

Kiểm tra: build Mini App thành công; chụp 5 tab, 3 trang con và 3 màn toàn màn hình ở 375px; thanh thu gọn hiện khi lướt xuống; bộ test Back/Esc, đăng nhập và lỗi theo ô vẫn đạt.

### [2026-12-02 11:40 +07:00] Nâng cấp giao diện theo phong cách TUNA: vùng đầu xanh đậm, thẻ xếp chồng, icon nổi khối (M1–M7, phương án A)

Lấy cảm hứng bố cục từ ảnh mẫu do người dùng gửi, nhưng giữ nền sáng, màu thương hiệu `#0045ce` và cách điều hướng cũ. Không đổi API, cơ sở dữ liệu hay hàm xử lý.

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| M1 | Header nền xanh than → xanh thương hiệu có quầng sáng; avatar 44px, tên 17px; chuông bo vuông mờ. Ngoài Trang chủ, header bo góc dưới | `tuna_zalo/src/components/Header.jsx`, `layout.jsx`, `css/app.scss` | Tạo điểm nhấn ngay khi mở app, tên người dùng nổi bật |
| M2 | Vùng xanh kéo dài trên Trang chủ (chuyên ngành · năm · kỳ + nút Đổi) và thẻ "Lịch hôm nay" xếp chồng 2 lớp, hiện ca học kế tiếp hoặc "Không có lịch học/thi", kèm số mục tự học hôm nay | `HomeSection.jsx`, `app.scss` | Thông tin quan trọng nhất trong ngày nằm ngay đầu màn hình |
| M3 | Khối "Chức năng": icon nổi khối bằng CSS (`.icon-3d`); nút xem tất cả 9 chức năng; "Tuỳ chỉnh" chọn tối đa 6 lối tắt, lưu theo từng tài khoản (`tuna_home_shortcuts__u<id>`); bảng chọn trượt lên, đóng bằng Back/Esc | `HomeSection.jsx`, `app.scss` | Mỗi sinh viên dùng chức năng khác nhau; trả lại lối vào Hỏi AI/Cộng đồng/Cài đặt mà không làm chật màn |
| M4 | "Lịch học sắp tới": tối đa 3 ca từ hôm nay, thẻ 2 cột (Tiết + giờ \| ngày, môn, phòng · giảng viên), viền màu theo loại (học/trực tuyến/thi); "Xem tất cả" mở Lịch học | `HomeSection.jsx` | Xem nhanh lịch các ngày tới mà không mở Lịch học |
| M5 | Thẻ nhiệm vụ có viền trái màu theo trạng thái | `HomeSection.jsx` | Đồng bộ với thẻ lịch |
| M6 | Thanh dưới: tab đang chọn là icon trong vòng tròn xanh nhạt có quầng sáng, chữ màu thương hiệu | `BottomBar.jsx` | Nhẹ mắt hơn khối xanh đặc |
| M7 | Lớp `.card-soft` và `.section-title` dùng chung; áp cho AI Hub (thêm tiêu đề "Công cụ AI", icon nổi khối), Tài liệu, Thông tin | `AIHubSection.jsx`, `DocsSection.jsx`, `ProfileSection.jsx`, `app.scss` | Các màn có cùng ngôn ngữ thiết kế |

Kiểm tra: build Mini App thành công; Chrome headless 375px với dữ liệu lịch mẫu; tuỳ chỉnh lối tắt lưu đúng theo tài khoản; bảng chức năng đóng bằng Back.

### [2026-12-02 11:23 +07:00] Gọn giao diện, chuyển động mượt, nút Back/Esc, form dễ dùng (K1–K6, L1–L7)

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| K1 | Gộp thanh trên 2 tầng thành 1 thanh xanh: avatar, lời chào nhỏ, tên, chuông 44px; bỏ dòng khẩu hiệu và hàng logo | `tuna_zalo/src/components/Header.jsx` | Header cũ chiếm khoảng 150px và lặp tên app; nay khoảng 90px |
| K2 | Trang chủ: lộ trình còn 1 dòng; 6 tiện ích trên 1 màn (bỏ Hỏi AI, Cộng đồng, Cài đặt vì đã có ở thanh dưới); thẻ nhiệm vụ chỉ còn nhãn, tiêu đề, nút, vuốt tay để đổi (bỏ tự xoay 5,5 giây); khối lịch bỏ "Mục tiêu", trạng thái trống 1 dòng | `tuna_zalo/src/pages/index/HomeSection.jsx` | Số chữ trên Trang chủ giảm từ 83 còn 31 (đo ở 375px) |
| K3 | Tài liệu: tiêu đề + nút "Tải lên" trên 1 hàng; bộ lọc có số đếm; bỏ "Danh sách mục đã lưu", "Thư viện số TUNA"; bỏ nút "Đọc" (chạm cả dòng để đọc) | `tuna_zalo/src/pages/index/DocsSection.jsx` | 68 → 26 chữ |
| K4 | AI Hub: thẻ công cụ còn tiêu đề + 1 dòng ngắn; bỏ tiêu đề "Chọn tác vụ xử lý AI" | `tuna_zalo/src/pages/index/AIHubSection.jsx` | 71 → 31 chữ |
| K5 | Hồ sơ: bỏ nhãn in hoa "TÀI KHOẢN & HỒ SƠ SINH VIÊN"; hạng trống hiển thị "Chưa có" | `tuna_zalo/src/pages/index/ProfileSection.jsx` | Bớt chữ, tránh xuống dòng ở 375px |
| K6 | Chuyển tab mờ dần + nhấc 8px trong 200ms; modal trượt lên 240ms, nền mờ dần; nhấn nút co 0,97; định nghĩa các class `animate-in`/`fade-in`/`slide-in-from-*`/`zoom-in-95` đang dùng sẵn; bỏ nhấp nháy liên tục | `tuna_zalo/src/css/app.scss`, `HomeSection.jsx`, `AIHubSection.jsx`, `StreakLeaderboardSection.jsx`, `ScheduleModal.jsx`, `LibraryModal.jsx`, `AcademicSurveyModal.jsx`, `DocsSection.jsx` | Lớp `page-transition` và các class trên chưa từng được định nghĩa (dự án không cài plugin) nên trước đây không có hiệu ứng; nhấp nháy liên tục gây phân tâm |
| L1 | Nút Back của điện thoại/Zalo đóng lớp trên cùng (modal, màn đọc, màn làm bài); ở tab phụ thì quay về Trang chủ | `tuna_zalo/src/services/backStack.js` (mới), `index.jsx`, `ScheduleModal.jsx`, `LibraryModal.jsx`, `NotificationModal.jsx`, `AcademicSurveyModal.jsx`, `DocsSection.jsx`, `AIHubSection.jsx`, `TasksSection.jsx`, `TimelinePage.jsx`, `ProfileSection.jsx`, `ChatSection.jsx` | Trước đây bấm Back là thoát hẳn Mini App |
| L2 | Đang ở Bài tập, Lịch trình, Xếp hạng thì tab "Trang chủ" vẫn sáng | `tuna_zalo/src/components/BottomBar.jsx` | Trước đây không tab nào sáng, người dùng mất phương hướng |
| L3 | Đăng nhập: nhớ email, MSSV, họ tên lần trước (xóa khi chủ động đăng xuất); ô OTP bàn phím số, tự điền mã từ SMS/email, chỉ nhận số, tự xác nhận khi đủ 6 số | `tuna_zalo/src/pages/index/index.jsx`, `ProfileSection.jsx` | Giảm thao tác nhập lại mỗi lần phiên hết hạn |
| L4 | Lỗi kỹ thuật (`Failed to fetch`, 502, `Unexpected token <`) đổi thành câu hướng dẫn | `tuna_zalo/src/services/friendlyError.js` (mới), `LibraryModal.jsx`, `AIHubSection.jsx`, `ProfileSection.jsx`, `index.jsx` | Người dùng không hiểu thông báo kỹ thuật |
| L5 | Lỗi hiện ngay dưới từng ô, viền đỏ, giữ nguyên dữ liệu đã nhập; email kiểm tra đuôi `.ctuet.edu.vn` khi rời ô | `index.jsx`, `ProfileSection.jsx` | Trước đây chỉ có 1 thông báo chung ở đầu form hoặc toast |
| L6 | Vùng chạm tối thiểu 44px cho 41 nút nhỏ (lớp `.tap-target` mở rộng vùng chạm vô hình); `aria-label` cho 48 nút chỉ có icon | `app.scss` và 12 file JSX | Nút 20–32px khó bấm trúng; trình đọc màn hình không đọc được nút icon |
| L7 | Phím Esc đóng lớp trên cùng (dùng chung `backStack`) | `backStack.js` | Hỗ trợ bàn phím trên máy tính/Zalo PC |

Kiểm tra: build Mini App thành công. Chrome headless ở 375px: mở Bài tập → tab Trang chủ sáng → Back về Trang chủ; tab Tài liệu → Esc về Trang chủ; thông báo và Lịch học đóng bằng Back; form đăng nhập điền sẵn và báo lỗi theo từng ô. Ảnh trước/sau được lưu trong scratchpad.

### [2026-12-02 11:04 +07:00] Chặn đăng nhập Google khi thiếu cấu hình, bỏ mã sinh viên viết cứng, dọn dữ liệu tạm khi đăng xuất (J1–J3)

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| J1 | Từ chối đăng nhập Google (503) và ghi log `[SECURITY]` khi thiếu `GOOGLE_CLIENT_ID` | `tuna_server/routes/auth.routes.js` | Thiếu biến này, `verifyIdToken` bỏ qua kiểm tra audience nên chấp nhận token Google của bất kỳ ứng dụng nào |
| J2 | Bỏ mã sinh viên mặc định `"B2300001"`; chưa xác định được người dùng thì không gọi API streak | `tuna_zalo/src/pages/index/TasksSection.jsx`, `tuna_zalo/src/components/NotificationModal.jsx` | Có thể lấy nhầm dữ liệu của một sinh viên cụ thể |
| J3 | Khi đăng xuất, xóa thêm `user_study_xp`, `user_current_streak`, `tuna_user_name`, `user_academic_profile` | `tuna_zalo/src/pages/index/ProfileSection.jsx` | Tài khoản đăng nhập sau thấy XP, chuỗi ngày và lộ trình của người trước |

Kiểm tra: server chạy với `DATABASE_URL` giả và `GOOGLE_CLIENT_ID` rỗng → `admin-google-login` trả 503; Mini App build thành công.

### [2026-12-02 10:49 +07:00] Sửa lỗi sinh viên hoàn thành nhiệm vụ nhưng không có điểm và hạng (H1–H4)

Quy tắc cộng điểm giữ nguyên: 10 XP mỗi ngày (phương án a), không đổi cấu trúc cơ sở dữ liệu.

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| H1 | API điểm danh dùng bảng `streak_logs` (khóa `UNIQUE user_id + activity_date`) làm căn cứ "đã nhận XP hôm nay", ghi bằng `INSERT … ON CONFLICT DO NOTHING` trong transaction. Chuỗi ngày tính theo việc có bản ghi của hôm qua hay không. "Hôm nay" tính theo giờ Việt Nam (`Asia/Ho_Chi_Minh`). XP cộng nguyên tử (`xp_points + 10`) | `tuna_server/routes/streak.routes.js` | **Lỗi hồi quy do đợt audit `2210803` gây ra:** dòng kiểm tra "đã điểm danh" dựa vào `users.last_active_date`, nhưng cột này có `DEFAULT CURRENT_DATE`, nên sinh viên đăng ký và làm nhiệm vụ trong cùng ngày bị coi là đã điểm danh, nhận 0 XP và không lên bảng. Đã tái hiện trên PostgreSQL thử nghiệm. Thêm vào đó, server chạy UTC nên từ 0h đến 7h sáng giờ Việt Nam bị tính sang ngày hôm trước |
| H2 | Mini App gọi điểm danh trước, chỉ đánh dấu "đã hoàn thành" và cập nhật XP theo số server trả về. Mất mạng, phiên hết hạn (401/403) hoặc lỗi server thì báo rõ, nhiệm vụ chưa bị đánh dấu xong để bấm lại. Nút đổi thành "Nộp bài & nhận XP hôm nay" | `tuna_zalo/src/pages/index/TasksSection.jsx` | Trước đây app cộng "+10 XP" trên máy rồi bỏ qua lỗi, nên sinh viên thấy có điểm mà server không ghi nhận |
| H3 | `GET /api/leaderboard` trả thêm `me` (hạng, tổng số người, XP, chuỗi ngày của người đang xem; `rank = null` nếu chưa có XP). Hồ sơ hiện hạng thật hoặc "Chưa xếp hạng"; tab Bảng xếp hạng có thẻ "Bạn đang xếp hạng N/Tổng" hoặc hướng dẫn cách vào bảng | `streak.routes.js`, `ProfileSection.jsx`, `StreakLeaderboardSection.jsx` | Hồ sơ từng hiển thị hạng "danh sách + 1", nên khi bảng trống, người 0 XP lại hiện "Top 1" |
| H4 | Trạng thái "đã làm nhiệm vụ hôm nay" lưu riêng theo tài khoản (tiện ích mới `services/dailyProgress.js`) | `tuna_zalo/src/services/dailyProgress.js` (mới), `TasksSection.jsx`, `HomeSection.jsx`, `TimelinePage.jsx` | Key trước đây dùng chung cả máy: tài khoản thứ hai trên cùng điện thoại thấy nhiệm vụ "đã xong" nên không nộp được |

Kiểm tra trên cụm PostgreSQL 17 tạm (cổng 55432, không đụng dữ liệu thật):
- Sinh viên mới: lần đầu +10 XP, chuỗi 1; lần hai trong ngày báo "đã nhận".
- Sinh viên có log hôm qua: chuỗi 3 → 4. Sinh viên bỏ lỡ 3 ngày: chuỗi 7 → 1, giữ kỷ lục 7.
- Bấm hai lần cùng lúc: chỉ cộng một lần. Không có token: 401.
- `me.rank` đúng cho người có XP và trả `null` cho người 0 XP.

Không cộng bù được XP cho những ngày đã mất: hệ thống không lưu bằng chứng hoàn thành nhiệm vụ trên server (`ai_tasks` không có cột trạng thái hoàn thành).

### [2026-12-02 10:44 +07:00] Bỏ mật khẩu mặc định, sửa xóa lịch khi mất mạng, toast cho Admin (G1–G3)

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| G1 | Bỏ mật khẩu điền sẵn `Admin@123` ở form tạo giảng viên và ô cấp lại mật khẩu. Để trống thì server tự sinh mật khẩu tạm ngẫu nhiên; mật khẩu này hiển thị một lần trên banner kèm nút sao chép. Sửa chú thích sai "mật khẩu mặc định là Admin@123" khi duyệt quyền truy cập (thực tế giảng viên đăng nhập bằng Google) | `tuna_admin/src/admin/ManageStaff.jsx` | Mật khẩu ai cũng đoán được: nếu Super Admin không đổi, tài khoản mới có thể bị chiếm |
| G2 | Xóa lịch trong Mini App: khi server từ chối hoặc mất mạng, giữ nguyên môn học trên màn hình và báo lỗi bằng toast; khi xóa thành công thì báo "Đã xóa" | `tuna_zalo/src/components/ScheduleModal.jsx` | Trước đây môn học biến mất trên máy dù server vẫn còn dữ liệu, mở lại thì hiện lại |
| G3 | Admin: thay 87 chỗ `alert()` ở 9 trang bằng toast (component `AdminToast` mới, tự đoán mức độ thành công/cảnh báo/lỗi từ nội dung cũ). `AutoScheduleModal` nhận thêm prop `onNotify` (component này hiện chưa được dùng nên vẫn dùng `alert` làm dự phòng). Giữ nguyên toàn bộ `window.confirm` | `tuna_admin/src/admin/components/AdminToast.jsx` (mới), `AdminLogin.jsx`, `ManageAI.jsx`, `ManageCommunity.jsx`, `ManageCurriculum.jsx`, `ManageLibrary.jsx`, `ManageMajors.jsx`, `ManageSchedules.jsx`, `ManageStaff.jsx`, `ManageUsers.jsx`, `components/AutoScheduleModal.jsx` | `alert()` chặn toàn màn hình mỗi lần lưu hoặc xóa; toast không làm gián đoạn và có màu theo mức độ |

### [2026-12-02 10:38 +07:00] Trải nghiệm tương tác: toast dễ đọc, chống bấm trùng, trạng thái chờ tải và trống (F1–F4)

Phạm vi: chỉ thêm state hiển thị, thuộc tính `disabled`, spinner và thông báo. Không đổi endpoint, payload, tên biến form hay ID. Chi tiết xem `ghichu.txt`; lý do xem `giaithich.txt`.

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| F1 | Toast trong Mini App dùng sắc đậm cùng tông: thành công `#047857`, lỗi `#b91c1c`, cảnh báo `#b45309`, thông tin `#1d4ed8`. Nút chữ trắng trên nền `amber-500` đổi sang chữ `slate-900`; nền `emerald-500` đổi sang `emerald-700`; nút "Yếu" dùng `rose-600` | `AcademicSurveyModal.jsx`, `LibraryModal.jsx`, `AIHubSection.jsx`, `ChatSection.jsx`, `ProfileSection.jsx`, `TasksSection.jsx`, `TimelinePage.jsx`, `StreakLeaderboardSection.jsx` | Chữ trắng trên `emerald-500` chỉ đạt 2.54:1, trên `red-500` đạt 3.76:1, trên `amber-500` đạt 2.15:1, đều dưới mức 4.5:1 |
| F2 | Chống gửi trùng: Mini App có 4 luồng (ScheduleModal lưu hàng loạt/thêm/xóa, TasksSection nộp bài +XP, TimelinePage lưu/xóa); Admin có 20 thao tác qua hook `useBusy` mới. Trong lúc chờ, nút bị khóa, có spinner và chữ "Đang lưu…". Wrapper của form luôn gọi `preventDefault` trước. Thêm style `:disabled` chung cho Mini App. TimelinePage báo lỗi khi server từ chối thay vì đóng form im lặng | Mini App: `ScheduleModal.jsx`, `TasksSection.jsx`, `TimelinePage.jsx`, `app.scss`. Admin: `useBusy.js` (mới), `AdminDashboard.jsx`, `AutoScheduleModal.jsx`, `ManageAI.jsx`, `ManageCommunity.jsx`, `ManageCurriculum.jsx`, `ManageLibrary.jsx`, `ManageMajors.jsx`, `ManageSchedules.jsx`, `ManageStaff.jsx`, `ManageUsers.jsx` | Bấm nhanh hai lần gửi hai request: tạo trùng lịch, cộng XP hai lần, xóa hai lần |
| F3 | Admin: ManageLibrary, ManageSchedules, ManageStaff, ManageUsers dùng cùng mẫu với các trang đã tốt (spinner khi tải; icon kèm câu hướng dẫn khi trống). Cảnh báo "chưa có khóa tuyển sinh" đổi từ chữ đỏ sang màu cảnh báo. Mini App Chat: khung chờ hình bong bóng khi đang tải lịch sử, kèm thông báo lỗi và nút "Thử lại" | `ManageLibrary.jsx`, `ManageSchedules.jsx`, `ManageStaff.jsx`, `ManageUsers.jsx`, `ChatSection.jsx` | Trước đây bảng chỉ có chữ trơn. Chat hiện "Gửi lời chào…" ngay cả khi đang tải hoặc mất mạng, khiến người dùng tưởng phòng trống |
| F4 | Mini App: thay 8 chỗ `alert()` bằng toast trong app (component `AppToast` mới) và viết lại lời nhắn theo hướng "chuyện gì xảy ra và làm gì tiếp" | `components/AppToast.jsx` (mới), `ScheduleModal.jsx`, `DocsSection.jsx` | Trong Zalo, `alert()` hiện hộp thoại kèm tên miền và chặn toàn màn hình. Giữ lại `alert` báo bị khóa tài khoản ở `ProfileSection.jsx` vì ngay sau đó app đăng xuất, người dùng cần thấy lý do |

### [2026-12-02 10:26 +07:00] Tinh chỉnh giao diện: tương phản chữ, thang cỡ chữ, khoảng cách & responsive (E1–E4)

Phạm vi: chỉ sửa `className` và `style` trong giao diện. Bảng màu thương hiệu giữ nguyên (`#0045ce` cho Mini App, `#185bf0` cho Admin). Không đổi ID, handler, tên biến form hay luồng gọi API. Chi tiết xem `ghichu.txt`; lý do bố cục và CSS xem `giaithich.txt`.

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| E1 | Màu chữ phụ trong Mini App đổi `text-slate-400` → `text-slate-500` (93 chỗ) hoặc → `text-slate-600` khi nằm trên nền `slate-100/200` hay `rose-50` (7 chỗ); placeholder cũng đổi sang `slate-500`. Admin đổi màu chữ `#94a3b8` → `#64748b`. Phần mô tả trong hero Dashboard dùng trắng 88% thay cho `text-white-50` | Mini App: 15 file `.jsx`. Admin: `AdminLogin.jsx`, `ManageAI.jsx`, `AdminDashboard.jsx` | `slate-400` trên nền trắng chỉ đạt 2.56:1, dưới mức tối thiểu 4.5:1 của WCAG AA. `slate-500` đạt 4.76:1 và `slate-600` đạt 7.6:1 |
| E2 | Mini App: chữ 8–10.5px → 11px (171 chỗ), 11px → 12px (99 chỗ); 4 huy hiệu đếm số giữ nguyên. Admin: gom 12 cỡ chữ inline về 4 bậc 11/12/13/14px (242 chỗ) | Mini App: 15 file `.jsx`. Admin: 12 file `.jsx` | Chữ dưới 11px khó đọc trên điện thoại. Các cỡ lẻ (9.5, 10.5, 11.5, 12.5px) làm phân cấp chữ không rõ ràng |
| E3 | Gộp hai khối `:root` bị trùng trong `app.scss`. Thêm biến `--top-inset: max(var(--sat), 38px)` và dùng chung cho 9 thanh tiêu đề (trước đây lẫn lộn 16/36/38px). Thêm viền focus khi dùng bàn phím, hỗ trợ `prefers-reduced-motion`, `100dvh`, chặn tràn ngang, đệm dọc cho `.truncate` để không cắt dấu tiếng Việt | `tuna_zalo/src/css/app.scss`, `Header.jsx`, `AcademicSurveyModal.jsx`, `LibraryModal.jsx`, `ScheduleModal.jsx`, `AIHubSection.jsx`, `DocsSection.jsx`, `TasksSection.jsx`, `TimelinePage.jsx` | Biến CSS bị khai báo hai lần với giá trị khác nhau. Mini App chạy với `actionBarHidden` nên cụm nút "… ✕" của Zalo đè lên góc trên; 38px là khoảng chừa an toàn và cần thống nhất ở mọi màn |
| E4 | Responsive ở 320–390px: thanh điều hướng đáy co padding ở màn dưới 375px và thêm `aria-current`; thẻ hồ sơ cho tên và huy hiệu tự xuống dòng; ô thống kê không bẻ nhãn; hero Tài liệu và tiêu đề Video tự xuống dòng; nhãn nhiệm vụ và Streak không bị bẻ dòng; Dashboard Admin dùng padding co giãn theo bề rộng (`clamp`) thay vì cố định 40px | `BottomBar.jsx`, `ProfileSection.jsx`, `DocsSection.jsx`, `HomeSection.jsx`, `AdminDashboard.jsx` | Đã chụp ảnh ở 320/375px (Mini App) và 390/1280px (Admin): trước khi sửa, tên sinh viên bị cắt còn "Ngu…" và nhãn bị vỡ dòng; sau khi sửa, không màn nào bị tràn ngang |

Chưa làm: **E5**, xóa `tuna_admin/src/index.css` và `tuna_admin/src/App.css` (mẫu Vite, không được import ở đâu), vì lệnh xóa bị môi trường chặn. Chủ dự án có thể xóa thủ công.

### [2026-12-02 +07:00] Sửa lỗi định tuyến, bổ sung API lịch tự học & chống XSS tài liệu (D1–D3)

Phạm vi: các hạng mục D1–D3 phát hiện sau đợt audit, đã được chủ dự án duyệt.

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| D1 | Khai báo route `/leaderboard` (và `/top/ranks`) **trước** `/:userId` trong router streak | `tuna_server/routes/streak.routes.js` | Router streak được gắn ở `/api`, nên `GET /api/leaderboard` bị `/:userId` bắt mất (userId = "leaderboard"). Kết quả là bảng xếp hạng trên Mini App luôn rỗng |
| D2 | Thêm API lịch tự học cá nhân trên bảng `learning_timelines` có sẵn: `GET /api/timelines?startDate&endDate`, `POST /api/timelines`, `PUT /api/timelines/:id`, `DELETE /api/timelines/:id`. Bắt buộc đăng nhập, định danh từ JWT, chỉ sửa/xóa được ca học của chính mình, kiểm tra dữ liệu đầu vào. Router được gắn trước các router ở `/api`; `POST /api/timelines/generate-wrr-plan` vẫn do `schedules.routes.js` xử lý | `tuna_server/routes/timelines.routes.js` (mới), `tuna_server/server.js` | `TimelinePage` và `HomeSection` của Mini App gọi các API này nhưng backend chưa có, nên không xem, thêm, sửa hay xóa được ca học |
| D3 | Làm sạch HTML chuyển từ file `.docx` bằng DOMPurify trước khi render qua `dangerouslySetInnerHTML`. Thêm Subresource Integrity (sha512, khớp mã cdnjs công bố) cho script mammoth tải từ CDN | `tuna_zalo/src/pages/index/DocsSection.jsx`, `tuna_zalo/package.json`, `tuna_zalo/package-lock.json` | File docx độc hại có thể chèn mã độc (XSS). Nếu CDN bị sửa đổi, trình duyệt sẽ từ chối chạy script |

### [2026-12-02 09:57 +07:00] Đợt bảo trì bảo mật & ổn định (Audit Giai đoạn 2)

Phạm vi: các hạng mục A1–A8, B1–B7, C1–C6 trong báo cáo audit, đã được chủ dự án duyệt ("Duyệt tất cả").

#### A. Chặn chiếm quyền quản trị (khẩn cấp)

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| A1 | Bỏ mật khẩu "cửa sau" `Admin@123` và việc so sánh mật khẩu dạng văn bản thô; chỉ chấp nhận hash bcrypt | `tuna_server/routes/auth.routes.js` | Trước đây tài khoản admin chưa có hash sẽ đăng nhập được bằng `Admin@123` |
| A2 | `/verify-otp` chỉ chấp nhận OTP đúng 6 chữ số và chỉ cho tài khoản `student`; danh sách reset mật khẩu chỉ lọc mã `RESET_REQ` | `auth.routes.js`, `staff.routes.js` | Trước đây có thể dùng chuỗi `RESET_REQ` làm OTP để lấy token Super Admin |
| A3 | Thêm `requireAdmin` / `requireSuperAdmin`, kiểm tra vai trò và trạng thái `is_active` / phê duyệt trực tiếp từ CSDL | `middlewares/auth.js`, `staff.routes.js`, `users.routes.js`, `community.routes.js`, `exams.routes.js`, `library.routes.js`, `schedules.routes.js` | Trước đây token sinh viên gọi được mọi API quản trị (tạo super_admin, xóa người dùng…) |
| A4 | Bắt buộc quyền quản trị cho các route trước đây không xác thực: thống kê/cấu hình AI, `admin.routes`, thêm/sửa/xóa CTĐT và ngành | `admin.routes.js`, `ai.routes.js`, `curriculum.routes.js`, `major.routes.js` | Ai cũng có thể tắt AI, đổi hạn mức, sửa chương trình đào tạo |
| A5 | `/admin-request-access` không còn đổi vai trò của tài khoản đã tồn tại | `auth.routes.js` | Chặn chuỗi tấn công sinh viên → giảng viên |
| A6 | Bỏ giá trị JWT secret dự phòng hardcode; server dừng khởi động nếu thiếu `JWT_SECRET` | `middlewares/auth.js`, `auth.routes.js` | Khóa mặc định công khai cho phép bất kỳ ai tự ký token |
| A7 | Vô hiệu hóa `/auth/zalo-login` (trả 410). `/student/link` và `/users/sync` bắt buộc token và chỉ sửa hồ sơ của chính mình | `auth.routes.js`, `student.routes.js`, `users.routes.js` | Endpoint cũ tin `zaloId` do client gửi lên, nên ai cũng mạo danh được người khác. Mini App không còn dùng endpoint này |
| A8 | Gỡ `tuna_admin/.env` và `tuna_server/.env` khỏi git index (file vẫn còn trên máy). Sửa `.gitignore` gốc (các mẫu trước đây bị bọc dấu nháy nên không có tác dụng) | `.gitignore`, git index | Khóa bí mật bị commit vào repo |

#### B. Chặn giả mạo & lạm dụng

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| B1 | Định danh người dùng chỉ lấy từ JWT (bỏ tin cậy `x-user-id`, `userId`, `email` do client gửi). Kiểm tra quyền sở hữu khi xóa hoặc ghi đè task, tài liệu, lịch cá nhân. Mini App lưu token sau khi xác thực OTP và tự gửi header `Authorization` | `server.js` (`optionalAuth`), `tasks.routes.js`, `documents.routes.js`, `schedules.routes.js`, `ai.routes.js`, `exams.routes.js`, `streak.routes.js`, `community.routes.js`, `student.routes.js`; `tuna_zalo/src/config.js` (mới), `app.jsx`, `pages/index/index.jsx`, `services/authService.js` | Lỗi IDOR: ai cũng đọc/xóa/ghi được dữ liệu của người khác |
| B2 | Socket.IO xác thực JWT qua `handshake.auth.token`. Gửi và thu hồi tin bắt buộc đăng nhập; `admin_warn_user` chỉ dành cho quản trị viên; không còn tự tạo user từ `userId` tùy ý; chống spam 20 tin/phút | `sockets/chat.socket.js`, `tuna_zalo/src/pages/index/ChatSection.jsx` | Mạo danh khi chat, cảnh báo giả |
| B3 | Giới hạn tần suất (in-memory, không thêm thư viện) cho send-otp (1 lần/60s mỗi email, 10 lần/15 phút mỗi IP), verify-otp, đăng nhập admin, yêu cầu cấp quyền/reset, AI, OCR, gửi tin nhắn. Tối đa 5 lần nhập sai OTP rồi hủy mã. OTP sinh bằng `crypto.randomInt` | `middlewares/rateLimit.js` (mới), `auth.routes.js`, `ai.routes.js`, `schedules.routes.js`, `community.routes.js` | Brute-force OTP, spam email, đốt quota Gemini |
| B4 | Upload chỉ nhận các đuôi tài liệu hợp lệ và có giới hạn dung lượng. `/uploads` trả `Content-Disposition: attachment` và `X-Content-Type-Options: nosniff` | `library.routes.js`, `curriculum.routes.js`, `server.js` | XSS lưu trữ qua file `.html`/`.svg`, làm đầy ổ đĩa |
| B5 | Điểm danh streak: XP cố định 10 phía server, mỗi ngày chỉ cộng 1 lần; bỏ `xpBonus` từ client. `exams/attempt` dùng định danh từ JWT | `streak.routes.js`, `exams.routes.js` | Gian lận XP và bảng xếp hạng |
| B6 | CORS theo whitelist: localhost, `*.zdn.vn`, `*.zalo.me`, `zbrowser://`, `*.onrender.com` (tắt được qua `ALLOW_ONRENDER_ORIGINS=false`) cùng các domain trong `ALLOWED_ORIGINS`. Python WRR bỏ CORS `*` (chỉ gọi server-to-server) | `server.js`, `tuna_python/wrr_service.py` | Trước đây mọi origin đều được chấp nhận kèm credentials |
| B7 | Ở production, ẩn chi tiết lỗi 5xx (SQL/stack). Lỗi upload trả 400 rõ ràng. Python giới hạn `total_days` ≤ 120, tối đa 50 môn, body ≤ 256KB, không trả `str(e)`. AI không cấp quyền khi không xác định được người dùng | `server.js`, `wrr_service.py`, `ai.routes.js` | Lộ cấu trúc CSDL; DoS service Python |

#### C. Chất lượng & hiệu năng

| Mã | Hạng mục | File thay đổi | Lý do |
|---|---|---|---|
| C1 | Phòng chat lấy 150 tin **mới nhất** (trước đây lấy 150 tin cũ nhất) | `community.routes.js` | Khi đã có hơn 150 tin, người dùng không thấy tin mới |
| C2 | Bọc `schedules/bulk-import` và `library/batch` trong transaction; tự dọn file đã ghi nếu lưu CSDL thất bại. Giới hạn 200 tiết/lần nhập và 6 ảnh/lần OCR | `schedules.routes.js`, `library.routes.js` | Tránh dữ liệu nửa vời |
| C3 | Thêm `.env.example` (chỉ có tên biến) cho server, admin, zalo; thêm script `npm start` / `npm run dev` | `tuna_server/.env.example`, `tuna_admin/.env.example`, `tuna_zalo/.env.example`, `tuna_server/package.json` | Tài liệu hóa cấu hình |
| C4 | Gom URL backend của Mini App về một chỗ, ghi đè được qua `VITE_API_BASE` | `tuna_zalo/src/config.js` + 14 file trong `tuna_zalo/src` | Trước đây URL bị hardcode ở 14 file |
| C5 | Gỡ `node_modules/`, `tuna_server/node_modules/`, `tuna_zalo/dist/`, `tuna_server/uploads/` khỏi git index (không xóa file trên máy) | `.gitignore`, git index | Repo nặng và chứa file người dùng |
| C6 | Xóa `tuna_server/server2.js` (bản cũ không dùng). Gỡ `tuna-project/` (bản clone cũ của chính repo này, không có thay đổi chưa push) khỏi git index | `tuna_server/server2.js`, `tuna-project` | Mã trùng lặp còn chứa lỗ hổng cũ |

#### Tác động cần lưu ý khi triển khai
- **Sinh viên phải xác thực OTP lại một lần** để nhận JWT (phiên cũ không có token).
- **Tài khoản admin chưa có mật khẩu bcrypt** sẽ không đăng nhập bằng mật khẩu được nữa. Cách xử lý: đăng nhập Google, hoặc Super Admin đặt lại mật khẩu (mật khẩu tối thiểu 8 ký tự).
- Nếu trang Admin chạy trên domain không thuộc `*.onrender.com`/localhost, cần khai báo domain đó trong `ALLOWED_ORIGINS`.
- **Phải xoay vòng toàn bộ khóa** từng nằm trong `.env` đã commit (DB, `JWT_SECRET`, Gemini, Brevo, Google). Đổi `JWT_SECRET` cũng vô hiệu hóa mọi token cũ, kể cả token có thể đã bị kẻ xấu tạo ra.
