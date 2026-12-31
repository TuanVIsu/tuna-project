# CODEMAP — TUNA (hệ thống quản lý và hỗ trợ học tập cho sinh viên, bản web)

> Cập nhật lần cuối: 01/01/2027 · DTC1 (tự duyệt học ghép không trùng giờ, duyệt SV một lượt: utils/pendingStudents.js) · TKB-TRUNG1 (lưu lịch quét ảnh không trùng: `sameLesson` trong schedules.routes) · HS1 (yêu cầu sửa hồ sơ của SV đã duyệt: utils/profileRequest.js) · LIB-SYNC1 (Thư viện app khớp quản trị) · DS1 (nhập danh sách SV: utils/studentImport.js, ImportStudentsModal) · LCN1 (chưa duyệt vẫn xem lịch tự thêm) · UI-HOME1 (gộp tin vào thẻ Lộ trình) · APP1 (làm đề: ExamPlayer; Sắp thi) · NHAC1 (nhắc theo giờ, báo đổi lịch: utils/reminders.js) · TD1 (tiến độ: ProgressModal, GET /student/progress) · OFF1 (mất mạng: sw.js, services/offline.js) · scripts/b5 · NGHI1 (báo nghỉ, học bù: utils/classNotices.js, CancelSessionModal, StudentAlerts) · NGHI2 (thông báo đẩy: utils/push.js, routes/notifications.routes.js, public-web/sw.js, services/push.js) · scripts/b4 · LC1 (buổi học nhiều lớp: bảng schedule_classes, utils/sharedClasses.js) · GHEP1 (học vượt/học lại: bảng student_courses, routes/courses.routes.js) · ST1 (học liệu nhiều ngành, môn đang học: utils/subjectScope.js) · CT5 (utils/planLinks.js) · MJ3 · EX2–EX3 (utils/examQuestions.js) · scripts/b1–b3 · UI-NAV2 (menu admin màu theo nhóm `TONES`, chuyển động `.sb-*`, `.page-enter`) · UI-QR2 (bộ lọc Câu hỏi cần duyệt một hàng `.qr-*`) · RP1 (báo cáo học tập + Excel: routes/reports.routes.js, ManageReports) · UI-NAV1 (menu admin nhóm, nền sáng) · PF1 (quản lý trường: routes/platform.routes.js, PLATFORM_ADMIN_EMAILS, ManageSchools) · AUD1 (nhật ký quản trị: utils/audit.js, ManageAuditLogs) · QR1 (duyệt câu nghi sai: routes/questionReview.routes.js, ManageQuestionReview) · DEP2 (npm audit 0 lỗ hổng ở cả 3 dự án; web lên Vite 8 + plugin-react 6, vite.config.mjs, build.target giữ mức Safari 14) · CHAT-SOCK1 (socket chat chỉ nối lại khi đổi tài khoản) · OTP-RM1 (bỏ forgetLogin/prefill) · RST1 (otp_code nới VARCHAR(20) trong ensureAvatarSchema, sửa lỗi 500 "Quên mật khẩu" admin) · DEP1 (gỡ thư viện không dùng) · QA-CLEAN1 (test tự dọn trường 2 còn sót) · UI-LOGIN3 (nút Google vẽ lại khi đổi bề rộng) · ZALO-RM1 (gỡ Zalo Mini App: tuna_zalo chỉ còn bản web, vite.config.js/index.html/src/main.jsx; server bỏ CORS, xác thực, webhook, /zalo-login của Zalo) · GG-LOGIN1 (SV đăng nhập Google, bỏ OTP: /auth/student-google-login, utils/googleAuth.js) · MT-A2/A3 (dữ liệu, chat, đăng nhập tách theo trường: config/db.js, scripts/a2_*.sql) · CHAT-PRIV3 (báo duyệt hồ sơ đúng người) · MT-A1 (bảng trường/cơ sở, school_id ở 14 bảng; chạy riêng bằng scripts/migrate-schools.js) · WEB2 (dev:web được đọc ../node_modules để có font icon) · WEB1 (bản web: vite.config.web.js, index.web.html, main.web.jsx, dist-web) · CHAT-PRIV2 (cảnh cáo/khóa chỉ gửi đúng người) · CHAT-PRIV1 (tin ẩn danh che danh tính ở server, đọc chat phải đăng nhập) · LOGIN1 (đăng nhập lại chỉ email + OTP, khóa MSSV/họ tên hồ sơ đã duyệt) · PRIV1 (cache tác vụ/tài liệu chỉ theo tài khoản, bỏ khóa chung) · DOC-TXT1 (lấy chữ thật từ docx/pdf cho AI, services/extractText.js) · AI-RETRY1 (Gemini thử lại khi quá tải, GEMINI_MODELS) · DB-ERR1 (pool.on error, không sập khi DB ngắt) · AI-GEO1 (server ưu tiên IPv4) · AI-ERR3 (production giữ câu lỗi 503) · AI-ERR1–2 (câu lỗi AI đúng lý do server, bài lỗi không vào "đã lưu") · GR1 (lời chào theo khung giờ, services/greeting.js) · UI-MJ2 (cột khóa ở Quản lý ngành gọn 1 dòng) · CT4 (Khung CTĐT theo ngành + khóa, bỏ ô Lớp, sửa/xóa ?scope=group) · SC6 (ô Lớp TKB lọc theo ngành/khóa, cột Lớp) · UI-US1 (tìm SV theo MSSV) · UI-SC6 (TKB admin: chuyển trang kiểu trang Người dùng, lọc loại lịch bo tròn) · CT3 (Khung CTĐT gộp môn trùng + class_count, CNTT ALL) · SEED4 (thêm lớp CNTT2311, KTPM2411) · SC5 (TKB admin tách khóa, mở đúng kỳ hiện tại) · SEED3 (học liệu mẫu khớp CTĐT, 00_lam_trong_du_lieu.sql) · LIB-PRIO (ưu tiên học liệu theo hồ sơ SV) · SEED2 (TKB hợp lý, 6 lớp, school.js) · XL1 (tuna_python/xuat_excel.py) · SEED1 (bộ dữ liệu test cho Supabase: tests/seed/) · IDX1 (chỉ mục attempts, token logs) · UI-MJ1 (form ngành trên mobile) · KH2 (một ngành nhiều khóa, nhãn "Khóa 2023") · DB2 (bỏ library_texts) · DB1 (xóa 4 bảng không dùng) · LT1–LT2 (bài hằng ngày theo lộ trình: thứ tự đoạn + thang độ khó) · QB1–QB2 (đổi giáo trình: chuyển câu đoạn sửa nhẹ, sinh câu theo nhu cầu) · FL1–FL2 · KH1 · CL1 · SC1–SC4 · DQ1
> Mục đích: đọc file này trước, chỉ mở file nguồn khi cần chi tiết.

## 1. Tổng quan
- TUNA là ứng dụng học tập cho sinh viên (nhiều trường), chạy trên web và hướng tới Google Play/App Store (Zalo Mini App đã gỡ ở ZALO-RM1):
  - đăng nhập bằng tài khoản Google email trường (trường nhận ra theo đuôi email);
  - thời khóa biểu, lịch thi, lộ trình tự học;
  - kho tài liệu, tạo trắc nghiệm và thẻ ghi nhớ bằng Gemini;
  - chuỗi ngày học, XP, bảng xếp hạng;
  - kênh chat cộng đồng;
  - nhiệm vụ hằng ngày do hệ dựa trên luật chọn.
- Trang quản trị phục vụ cán bộ: người dùng, chương trình đào tạo, lịch, học liệu, đề thi, AI, kiểm duyệt cộng đồng, nhân sự.
- Stack:
  - **tuna_server:** Node.js, Express 5, pg (PostgreSQL), JWT, Multer, Socket.IO 4, google-auth-library, `@google/genai`, pdf-parse, mammoth.
  - **tuna_zalo (web sinh viên, tên thư mục giữ từ thời Zalo):** React 18, Tailwind 3 cùng Bootstrap 5, Vite 8 (`build.target` giữ mức es2020/Safari 14 cho máy cũ).
  - **tuna_admin:** React 19, Bootstrap 5, Vite.
  - **tuna_python:** Flask và gunicorn, dịch vụ chia ca tự học theo Smooth Weighted Round-Robin.
  - Triển khai trên Render.
- Lệnh:
  - **Server:** cài bằng `cd tuna_server && npm install`; chạy dev bằng `npm run dev`; chạy thật bằng `npm start`.
  - **Kiểm thử:** `npm run test:qa`. Lệnh cần các biến `QA_DB_USER`, `QA_DB_NAME` (tên phải chứa "test"), `QA_DB_PORT`, và chỉ chạy trên CSDL kiểm thử riêng.
  - **Web sinh viên:** `cd tuna_zalo && npm run dev` (cổng 3001), build bằng `npm run build` ra `dist-web/` (tên cũ `dev:web`, `build:web` vẫn chạy).
  - **Admin:** `cd tuna_admin && npm run dev`, build bằng `npm run build`.
  - **Python:** `pip install -r tuna_python/requirements.txt`, rồi `python tuna_python/wrr_service.py`.

## 2. Cây thư mục
```
TUNA/
├── tuna_server/
│   ├── server.js          # Express + Socket.IO, gắn route, CORS, chạy migration khi khởi động
│   ├── config/            # db.js (pool pg), migrations.js (bảng bổ sung), streak.js (XP, ngày giờ VN)
│   ├── middlewares/       # auth.js (JWT, phân quyền, gia hạn phiên), rateLimit.js
│   ├── routes/            # các file *.routes.js — xem mục 5
│   ├── rules/             # hệ dựa trên luật: facts.js, studyRules.js, engine.js
│   ├── sockets/           # chat.socket.js (kênh cộng đồng thời gian thực)
│   ├── utils/             # chunker, questionBank, gemini, aiQuota, extractText, validate, publicError, googleAuth, sharedClasses, subjectScope, planLinks, examQuestions
│   └── tests/             # qa.harness.js + qa.study.js, qa.students.js, qa.scan.js, qa.notices.js (415 ca), qa.test.js, schema.sql (cấu trúc CSDL, không có dữ liệu), seed/ (SQL dựng + dữ liệu mẫu cho Supabase test)
├── tuna_zalo/              # web sinh viên: vite.config.mjs, index.html (class tuna-web), src/main.jsx, public-web/ (manifest, icon); CSS riêng dưới .tuna-web
├── tuna_zalo/src/
│   ├── main.jsx, config.js # main: điểm vào; config: API_BASE, gắn token vào mọi fetch, nhận X-Renewed-Token
│   ├── pages/index/       # index.jsx (đăng nhập + điều hướng tab) và các Section
│   ├── components/        # Header, BottomBar, các Modal, ConfirmSheet, AppToast
│   └── services/          # aiService, authService, session, dailyProgress, avatar, backStack, lazyPage
├── tuna_admin/src/
│   ├── App.jsx, main.jsx
│   └── admin/             # AdminLayout (menu) + AdminLogin + Manage*.jsx, useBusy, components/AdminToast
├── tuna_python/wrr_service.py
├── tuna_python/xuat_excel.py      # tải toàn bộ CSDL về Excel (chỉ đọc, TUNA_DB_URL), requirements-xuat-excel.txt
├── README.md, ghichu.txt, giaithich.txt   # nhật ký thay đổi / kỹ thuật / nguyên nhân gốc rễ
├── baocao_doan4/          # LaTeX báo cáo đồ án (chưa commit)
└── vibe_code/             # ghi chú cá nhân (KHÔNG commit)
```

## 3. Bản đồ file

### 3.1 tuna_server
| File | Vai trò | Hàm / export chính | Phụ thuộc |
|---|---|---|---|
| server.js | Khởi động HTTP + Socket.IO, CORS, `/uploads`, gắn route, gọi migration; DNS ưu tiên IPv4; production che lỗi 5xx trừ 503 | — | routes/*, sockets/chat.socket, config/migrations |
| config/db.js | Pool PostgreSQL (`DATABASE_URL` hoặc `DB_*`), `pool.on("error")` chống sập khi DB ngắt. [MT-A2] Mọi truy vấn chạy bằng vai trò `tuna_app` trong phạm vi một trường; ngoài phạm vi thì báo lỗi | `query`, `connect`, `platform` (pool gốc: chỉ migration/test), `runAsUser`, `runAsSchool`, `runAsPlatform`, `keepScope` (bọc multer), `currentSchoolId`, `clearSchoolCache`, `schoolSetupProblem` | pg |
| config/migrations.js | Tạo bảng/cột/chỉ mục bổ sung khi khởi động | `inspectSchoolSchema`/`ensureSchoolSchema`/`revertSchoolSchema` ([MT-A1] nhiều trường, KHÔNG chạy khi khởi động: `scripts/migrate-schools.js` hoặc dán `scripts/a1_nhieu_truong.sql`), `ensureAvatarSchema` (kèm [RST1] nới `users.otp_code` lên VARCHAR(20) cho dấu RESET_REQ), `ensureQuestionBankSchema`, `ensurePerformanceIndexes` (attempts(user_id, question_id), ai_token_logs(user_id, created_at)) | db |
| config/streak.js | Hằng số XP điểm danh, biểu thức "hôm nay" giờ VN | `DAILY_CHECKIN_XP` (10), `TODAY_VN` | — |
| middlewares/auth.js | Ký/kiểm JWT; SV 30 ngày, còn < 7 ngày thì trả `X-Renewed-Token`; 401 `SESSION_EXPIRED` | `signStudentToken`, `verifyToken`, `optionalAuth`, `requireUser`, `requireAdmin`, `requireSuperAdmin`, `requirePlatformAdmin` (super admin + email trong `PLATFORM_ADMIN_EMAILS`, đọc email từ CSDL), `isPlatformEmail`, `requireRole`, `getAuthUserId`, `isAdminToken` | jsonwebtoken, db |
| middlewares/rateLimit.js | Giới hạn tần suất trong bộ nhớ | `createRateLimiter`, `byUserOrIp` | — |
| routes/auth.routes.js | [GG-LOGIN1] `POST /student-google-login`: token Google -> `schoolOfEmail` (đuôi email) -> có MSSV thì cấp JWT (không ghi đè MSSV/họ tên), chưa có thì trả `needsProfile` + `profile`, gửi lại kèm `userCode` thì tạo SV Chờ duyệt đúng trường; chặn admin, `is_active=false`, `google_id` khác `sub`, MSSV trùng trong trường. Đăng nhập admin bằng mật khẩu/Google, xin quyền, xin đặt lại mật khẩu (`otp_code`=RESET_REQ). OTP email đã bỏ | — | utils/googleAuth, auth |
| routes/student.routes.js | Liên kết MSSV (`/link` đổi họ tên/MSSV/ngành/lớp -> Chờ duyệt), hồ sơ, thông báo chuông, gợi ý theo luật | — | rules/*, streak |
| routes/schedules.routes.js | Lịch cá nhân/trường, nhập Excel/OCR (buổi trùng xét bằng `sameLesson` — TKB-TRUNG1), admin CRUD lịch (nhận `sharedClasses[]`, PUT thêm `applyShared` áp cho mọi buổi của môn — LC1), lập lộ trình WRR (gọi Python với số tín chỉ thật từ khung CTĐT, dự phòng theo trọng số luật), streak cũ | — | rules, `WRR_SERVICE_URL` |
| routes/notifications.routes.js | [NGHI2] Bật/tắt thông báo đẩy theo thiết bị; khóa công khai; một trình duyệt chỉ thuộc tài khoản đang đăng nhập | — | utils/push |
| utils/classNotices.js | [NGHI1] Tin báo nghỉ / học bù / mở lại: lưu vào `student_notifications` trong giao dịch, rồi gửi socket `student_notice` + đẩy chạy nền | `describeSlot`, `saveNotices`, `sendNotices` | rules/facts, push, chat.socket |
| utils/reminders.js | [NHAC1] Nhắc lịch thi (tối trước, bù buổi sáng), nhắc giữ chuỗi; ghi dấu vào CSDL trước khi gửi | `runReminders`, `startReminders` | utils/push, utils/classNotices, db |
| utils/push.js | [NGHI2] Gửi web push, lọc host (chống SSRF), xóa máy hết hạn (404/410); test thay `transport.send` | `parseSubscription`, `publicKey`, `sendPush`, `transport`, `MAX_DEVICES` | web-push, db |
| routes/courses.routes.js | [GHEP1] Môn học ghép: SV tìm môn + lớp (không phân biệt dấu), gửi/hủy yêu cầu; không trùng giờ thì tự duyệt (`auto`), trùng giờ hoặc từng bị từ chối/gỡ (`wasRefused`) thì chờ admin [DTC1]; admin duyệt, từ chối, thêm, gỡ; tối đa 20 môn/SV, đếm buổi trùng giờ `clashes` | — | rules/facts, audit |
| utils/sharedClasses.js | [LC1] Lớp học cùng một buổi | `splitClasses`, `planForClass`, `describeClasses`, `attachClasses`, `applyToSiblings`, `scopeParams`, `countScope`, `clearScope` (nạp đè không mất buổi của lớp khác) | rules/facts |
| utils/subjectScope.js | [ST1] Môn được học ở ngành/khóa/lớp nào, mã môn tương ứng | `readMajors`, `readCodes`, `findSubjectScopes`, `isStudying`, `equivalentSubjects` | db |
| utils/planLinks.js | [CT5] Giữ liên kết lịch – khung khi nạp lại khung | `snapshotLinks`, `relinkSchedules`, `adoptOrphans` | — |
| utils/examQuestions.js | [EX2] Lưu câu của đề, dùng lại câu trùng trong ngân hàng | `saveExamQuestions`, `ExamQuestionConflict` | aiQuota |
| routes/timelines.routes.js | CRUD ca tự học của SV | — | auth |
| routes/documents.routes.js | Tài liệu cá nhân của SV | — | db |
| routes/tasks.routes.js | Lịch sử tác vụ AI Hub (`ai_tasks`); GET trả `dailyDate` dạng `YYYY-MM-DD` | — | db |
| routes/ai.routes.js | Sinh nội dung AI (bộ đệm theo `content_hash`), ngân hàng câu theo môn, bài thử thách hằng ngày, cấu hình/thống kê AI cho admin | — | gemini, aiQuota, questionBank |
| routes/questions.routes.js | `POST /from-document`: lấy câu theo đoạn, thiếu mới gọi AI; `mode: path` (lộ trình), `difficulty: auto` (thang độ khó), `goal` | — | questionBank, chunker, aiQuota |
| routes/exams.routes.js | Đề thi admin; `/attempt` ghi lượt trả lời, đánh dấu câu `suspect` (origin ai/carried) | — | db |
| routes/library.routes.js | Học liệu: tải lên lô, sửa, ẩn/hiện, xóa; trích chữ rồi đồng bộ đoạn `lib:<id>`; chỉ sinh sẵn câu khi Admin chọn `pregenerate` (mặc định sinh theo nhu cầu); nhập đề Excel (cột nhận theo tiêu đề khớp đúng — EX3); `GET /subject-scopes`, `relatedCodes`, `isStudying` (ST1) | — | multer, extractText, questionBank |
| routes/community.routes.js | Tin nhắn (gửi, thu hồi ≤ 60 phút), trạng thái khóa; admin: xem, xóa, cảnh cáo, khóa/mở khóa | — | io (`app.get('io')`) |
| routes/users.routes.js | Admin: danh sách, duyệt, nhập danh sách một lượt (DS1), sửa, xóa SV; SV: đồng bộ hồ sơ, ảnh đại diện | — | db, utils/studentImport, utils/profileRequest, utils/pendingStudents |
| utils/pendingStudents.js | [DTC1] Hàng chờ duyệt SV: cảnh báo đối chiếu lớp (`warnings`), hồ sơ duyệt ngay được (`ready`), duyệt một lượt | `listPending`, `approveReady` | rules/facts, db |
| utils/profileRequest.js | [HS1] SV đã duyệt xin sửa hồ sơ: chỉ lưu trường khác hồ sơ vào `users.profile_request`, admin duyệt mới đổi | `isApproved`, `diffProfile`, `saveRequest`, `decideRequest` | rules/facts, validate, db |
| utils/studentImport.js | [DS1] Đọc danh sách dán/Excel, phân loại từng dòng (add/approve/fill/keep/skip), tạo sẵn tài khoản đã duyệt | `parseList`, `rowsToText`, `planImport`, `saveImport`, `NEVER_LOGGED_IN_SQL` | rules/facts, db |
| routes/staff.routes.js | (super admin) nhân sự, duyệt quyền, đặt lại mật khẩu | — | db |
| routes/platform.routes.js | [PF1] `GET /me` (mọi admin: trường + `isPlatformAdmin`); còn lại chỉ quản trị hệ thống, chạy `runAsPlatform`: trường (thêm trọn gói trường + đuôi + super admin, sửa, tạm ngưng), đuôi email (`overlappingDomain`, chặn đuôi công cộng), cơ sở; `multiSchoolReady` (đã chạy a2_truoc chưa) | — | db, audit |
| routes/questionReview.routes.js | [QR1] Câu `suspect`/`hidden`: thống kê lượt, % đúng, phân bố đáp án; sửa & phát lại (`is_verified`), giữ, ẩn; chỉ câu công khai (`PUBLIC_ONLY`) | — | aiQuota.normalizeOptions, audit |
| routes/curriculum.routes.js, major.routes.js | Khung chương trình đào tạo, ngành; một ngành nhiều khóa (`applied_cohort` = "K22, K23", `parseAppliedCohorts`; "ALL" = mọi khóa đang mở); GET / ở "Tất cả các lớp" gộp môn trùng (DISTINCT ON) + `class_count`; [CT4] `classesOfCohort`, POST /subject không lớp -> mọi lớp của khóa, PUT·DELETE `?scope=group`, upload-excel "all" -> mọi lớp (transaction) | — | db |
| routes/streak.routes.js | Bảng xếp hạng, streak theo user, điểm danh `+10 XP` | — | config/streak |
| routes/admin.routes.js | Thống kê tổng quan, bật/tắt AI | — | db |
| rules/facts.js | Bộ nhớ làm việc: lịch 14 ngày (lịch cá nhân, và lịch trường khi đã duyệt và khớp ngành/khóa/lớp như `/student-schedule`), lượt làm bài 14 ngày, streak, giờ VN | `buildFacts`, `sameSubject`, `subjectKey`, `ownScheduleFilter` (điều kiện "lịch của chính SV", dùng chung cho /student-schedule, luật, WRR), `resolveClassInfo` (lớp -> ngành/khóa từ CTĐT + lịch), `cohortKey`, `CLASS_SESSIONS_SQL` (buổi của mọi lớp, kể cả lớp học cùng), `coursePlan` (môn học ghép đã duyệt), `currentSubjects` (môn đang học: −21..+35 ngày), `studentsOfSession` (mọi SV của một buổi, chiều ngược của `ownScheduleFilter`); buổi nghỉ (`cancelled_at`) bị bỏ khỏi luật | db |
| rules/studyRules.js | Cơ sở tri thức R1–R6 | mảng luật | — |
| rules/engine.js | Suy diễn tiến, giải quyết xung đột, trọng số môn | `run`, `RULES` | studyRules |
| sockets/chat.socket.js | join/leave room, send/recall message, typing, admin_warn_user; phòng theo trường `sys:members:<trường>`, `sys:admins:<trường>`, `chat:<trường>:<nhóm>`, và `sys:user:<id>`, che danh tính tin ẩn danh | (hàm nhận `io`), `toPublicMessage`, `broadcastMessage`, `notifyPenalty`, `notifyMembers`, `notifyProfile`, `notifyApproved` (DS1) | db, auth |
| utils/chunker.js | Chuẩn hóa chữ, chia đoạn theo nội dung (600/2000/2600 ký tự), SHA-256 | `normalizeText`, `chunkText`, `hashChunk`, `analyzeDocument`, `canonical`, `sha256` | crypto |
| utils/questionBank.js | Đồng bộ chỉ mục tài liệu (chuyển câu sang đoạn sửa nhẹ, Jaccard cụm 3 từ ≥ 0.85), chọn câu chưa làm (rải đều hoặc theo lộ trình), thang độ khó, gọi AI theo lô, sinh sẵn cho học liệu | `syncDocument` (`carryQuestions`), `suggestLevel`, `LEVELS`, `planPath`/`chunkMastery` (nội bộ), `removeDocument`, `pickQuestions`, `pregenerateForLibrary`, `aiAvailable`, `KINDS`, `PUBLIC_BANK_SQL` | chunker, gemini |
| utils/gemini.js | Gọi Gemini theo danh sách `GEMINI_MODELS` (mặc định `gemini-3.6-flash`, `gemini-3.5-flash-lite`); lỗi tạm thời (503/429) thử lại 2 lần có backoff rồi mới đổi model | `generateContentWithFallback` | @google/genai |
| utils/aiQuota.js | Cấu hình AI, hạn mức token/ngày, ghi `ai_token_logs` | `getOrCreateAiSettings`, `checkUserTokenLimit`, `normalizeOptions`, `logAiTokens` | db |
| utils/extractText.js | Trích chữ PDF/DOCX/TXT (tối đa 400.000 ký tự) | `extractText` | pdf-parse, mammoth |
| utils/googleAuth.js | Kiểm ID token Google; `GOOGLE_CLIENT_ID` một hoặc nhiều ID cách dấu phẩy (web, Android, iOS); test thay `verify` bằng hàm giả | `isConfigured`, `verify`, `clientIds` | google-auth-library |
| utils/validate.js, publicError.js | Làm sạch chuỗi, kiểm ngày; ẩn lỗi CSDL khỏi client | `cleanText`, `isValidDate`, `publicError`, `errorStatus` | — |
| routes/reports.routes.js | [RP1] Báo cáo học tập (chỉ đọc): tổng quan, theo môn, theo lớp, SV ít hoạt động (hoạt động = làm bài/điểm danh/dùng AI); `/export` xuất .xlsx 4 trang | `buildReport` | xlsx, config/streak |
| utils/audit.js | [AUD1] `logAdmin(req, action, target, details, { schoolId })` ghi `admin_audit_logs`, nuốt lỗi; thao tác cấp hệ thống truyền `schoolId` trường bị tác động | `logAdmin` | db |
| tests/qa.harness.js | Dựng router thật trên CSDL test, seed dữ liệu giả, 415 ca kể cả `qa.study.js` (đào tạo, học ghép), `qa.students.js` (nhập danh sách SV, lịch cá nhân, yêu cầu sửa hồ sơ), `qa.scan.js` (quét ảnh, lưu không trùng) và `qa.notices.js` (báo nghỉ, thông báo, nhắc lịch, tiến độ); `QA_ONLY=core\|chat\|modules\|modules2\|study\|notices` để chạy song song, mỗi phần một CSDL + cổng (đăng nhập Google qua hàm verify giả; `purgeExtraSchools` dọn trường 2 do lượt trước bỏ dở) | `runQa` | toàn bộ routes |
| tests/seed/ | Dựng CSDL test từ đầu: `00_xoa_bang_test.sql` (DROP 30 bảng, chỉ test), `00_lam_trong_du_lieu.sql` (TRUNCATE 23 bảng + RESTART IDENTITY, khi bảng đã có dữ liệu -> chạy thẳng 02), `01_tao_bang.sql` (cấu trúc, đã gồm A2 + B1 + B4), `02_du_lieu_mau.sql` (dữ liệu giả đủ 23 bảng, ngày theo CURRENT_DATE, mật khẩu Admin/GV `TunaTest@2026`); `gen.js` + `content.js` + `school.js` (khung CTĐT 4 năm của 8 lớp HTTT2311/HTTT2312/HTTT2411/CNTT2311/CNTT2411/KTPM2411/KTPM2511/ANM2611 + xếp TKB 15 tuần không trùng lớp/GV/phòng) sinh lại 02; `smoke.js` chạy router thật trên CSDL đã nạp (biến SEED_DB_*), 55 kiểm tra | `node tests/seed/gen.js`, `buildSchool` | toàn bộ routes |

### 3.2 tuna_zalo/src
| File | Vai trò |
|---|---|
| config.js | `API_BASE` (`VITE_API_BASE`), `installAuthFetch`: gắn `Authorization` cho mọi fetch tới backend, lưu `X-Renewed-Token`, phát sự kiện hết phiên |
| main.jsx | Điểm vào web: nạp CSS, cài auth fetch, render IndexPage |
| pages/index/index.jsx | Màn đăng nhập Google (`loadGsi`, `submitGoogle`, `VITE_GOOGLE_CLIENT_ID`; lần đầu bước "Hoàn tất hồ sơ" MSSV + họ tên, giữ credential gửi lại); sau đăng nhập: điều hướng tab (`home`, `aihub`, `docs`, `community`, `profile`, cùng `timeline`, `tasks`, `streak`) và modal (`schedule`, `library`) |
| pages/index/HomeSection.jsx | Trang chủ: 3 nhiệm vụ/ngày từ `/student/recommendations`, mục gập "Vì sao học môn này?", trọng tâm lưu theo ngày; tin nghỉ học và lịch thi ở cuối thẻ Lộ trình (`soonNews`, tối đa 2 dòng); chưa làm khảo sát thì hiện thẻ nhắc (cờ `tuna_survey_asked`) |
| pages/index/AIHubSection.jsx | Chọn tài liệu nguồn, tạo trắc nghiệm / thẻ ghi nhớ / tóm tắt, lịch sử tác vụ (tác vụ lỗi bỏ cờ lưu; `isKeptTask` khi xóa/dọn lịch sử) |
| pages/index/TasksSection.jsx | Làm bài trắc nghiệm, lật thẻ; gửi lượt trả lời kèm `questionId`; "Bài tập đã lưu" bỏ bài đang tạo/lỗi |
| pages/index/DocsSection.jsx | Kho tài liệu cá nhân, video bài giảng gợi ý (từ `/library` → `all`); mở mục này đánh dấu nhiệm vụ 3 |
| pages/index/ChatSection.jsx | Kênh cộng đồng qua Socket.IO: gửi, trả lời, thu hồi, gõ phím, bị cảnh cáo/khóa, tin bị admin xóa; effect socket chỉ phụ thuộc `myUserId`, tên/biệt danh đọc qua `socketCtxRef` (CHAT-SOCK1) |
| pages/index/TimelinePage.jsx | Lộ trình tự học, tạo lịch WRR, CRUD ca tự học |
| pages/index/StreakLeaderboardSection.jsx | Chuỗi ngày học, bảng xếp hạng |
| pages/index/ProfileSection.jsx | Hồ sơ, ảnh đại diện, Tiến độ của tôi, đăng xuất |
| components/Header.jsx, BottomBar.jsx, layout.jsx, PageHero.jsx, ScreenBar.jsx | Khung giao diện, thanh tab, chuông thông báo; lời chào theo giờ `services/greeting.js` `greetingFor` (GR1) |
| components/NotificationModal.jsx | Ngăn trượt thông báo (`/student/notifications`); tải lại khi có sự kiện `tuna_student_notice` |
| components/StudentAlerts.jsx | [NGHI1] Chạy nền trong layout: socket `student_notice` và `user_verify_status_<id>` (vừa được duyệt), đồng bộ lịch khi mở/quay lại app, mở Thời khóa biểu khi bấm tin đẩy (`/?mo=schedule`) |
| components/PushPrompt.jsx, services/push.js | [NGHI2] Dòng bật/tắt trong ngăn Thông báo; `getPushState`, `enablePush`, `disablePush`, `refreshPush` |
| ../public-web/sw.js | [NGHI2] Service worker: nhận và mở tin đẩy; [OFF1] lưu vỏ app để mở khi mất mạng (trang: mạng trước; `/assets/`: bản lưu trước; không lưu API) |
| services/offline.js | [OFF1] `enableOffline`: đăng ký sw.js ở bản build, gửi danh sách tệp đang dùng (`tuna_keep`) |
| components/ExamPlayer.jsx | [APP1] Làm đề trắc nghiệm: đồng hồ, nộp bài, tự nộp khi hết giờ, điểm + đáp án, lưu lượt làm |
| components/ProgressModal.jsx | [TD1] Tiến độ của tôi: tỉ lệ đúng theo môn 30 ngày, môn cần ôn lên đầu |
| components/ScheduleModal.jsx | Thời khóa biểu, lịch thi, thêm lịch cá nhân (chỉ lịch tự thêm có nút xóa); mất mạng thì hiện lịch đã lưu; chưa duyệt thì chỉ có lịch tự thêm và một dòng báo (LCN1); export `syncStudentSchedules` (trả `{items, pending}`), `dropClassSchedules` (lịch lưu `user_custom_schedules` cho Trang chủ/Lộ trình) |
| components/CourseRequests.jsx | [GHEP1] Khối "Môn học ghép" trong Thời khóa biểu: gửi, xem trạng thái, hủy yêu cầu |
| components/LibraryModal.jsx | Học liệu của trường, tạo câu từ học liệu; `matchesMajor`, `priorityOf` (môn đang học lên đầu, rồi đúng ngành + năm/kỳ; không ẩn); "Môn của tôi" gồm cả môn học ghép (`isStudying`), ngành lấy từ hồ sơ trước, khảo sát sau (`myMajor`); tải lỗi thì có nút Thử lại (`loadError`) |
| components/AcademicSurveyModal.jsx | Khảo sát 3 bước (ngành và học kỳ → môn → mục tiêu), lưu `user_academic_profile` |
| components/ConfirmSheet.jsx, AppToast.jsx | Hộp xác nhận (thay `confirm` trên iOS), thông báo nổi |
| services/aiService.js | Mọi lời gọi AI/tài liệu/tác vụ: `generateFromDocument`, `questionsForDoc`, `recordQuizAttempt`, `recordQuizAnswers`, `fetchStudyRecommendations`, CRUD tài liệu/tác vụ; cache chỉ theo tài khoản (`readCachedTasks`, `readCachedDocs`) |
| services/session.js, authService.js | Xóa phiên (`clearSession()`, kèm dọn khóa cũ `tuna_login_prefill`), sự kiện hết phiên; đọc người dùng đã lưu (`getInitialUser`, `getCurrentUser`). `autoZaloLogin` đã bỏ (ZALO-RM1) |
| services/dailyProgress.js | `getDaily` / `setDaily` theo ngày; `resetTodayFocus` (bỏ môn trọng tâm đã khóa khi hồ sơ đổi) |
| services/extractText.js | Lấy chữ từ tệp tải lên cho AI (mammoth .docx, pdf.js PDF, .txt); `isUnreadableContent` chặn nội dung rác cũ |
| services/avatar.js, backStack.js, lazyPage.jsx, friendlyError.js | Ảnh đại diện, nút Back của điện thoại/trình duyệt, tải trang lười, câu lỗi dễ hiểu (5xx có câu tiếng Việt của server thì giữ nguyên) |

### 3.3 tuna_admin/src/admin
| File | Vai trò |
|---|---|
| AdminLogin.jsx | Giao diện `lg-*` (admin.css), hình `LoginArt`; đăng nhập mật khẩu/Google (`VITE_GOOGLE_CLIENT_ID`), xin quyền, quên mật khẩu |
| AdminLayout.jsx | Khung, chuông thông báo; lưu `admin_token`, `admin_profile`. [UI-NAV1] Menu `menuTree` có nhóm (`g-training`, `g-content`, `g-system`), `GROUP_OF` tự mở nhóm khi chuyển trang, `SUPER_ONLY`; gọi `/platform/me` (tên trường, cờ quản trị hệ thống) và đếm câu nghi sai mỗi 60 giây. [UI-NAV2] `TONES` + `toneStyle` (biến CSS `--c/--ct/--cb` cho từng nhóm), nhóm con luôn render trong `.sb-collapse` (`inert` khi gập), nội dung bọc `.page-enter` theo `activeTab` |
| AdminDashboard.jsx | Thống kê tổng quan |
| ManageUsers.jsx | Duyệt / sửa / xóa sinh viên (gọi `/users`, nếu lỗi thì thử `/admin/users`); cảnh báo lớp (`warnings` từ `GET /pending`), nút "Duyệt tất cả" cho hồ sơ `ready` (DTC1); ô MSSV `searchCode` lọc trên trình duyệt (UI-US1); tab "Học ghép", menu "Môn học ghép" (GHEP1); nút "Nhập danh sách", nhãn "Chưa đăng nhập" (DS1) |
| components/StudentCourses.jsx | [GHEP1] `CourseRequests` (duyệt yêu cầu), `StudentCoursesModal` (môn học ghép của một SV) |
| components/ClassPicker.jsx | [LC1] Ô "Các lớp học cùng" |
| components/CancelSessionModal.jsx | [NGHI1] Hộp thoại Báo nghỉ / Xếp lịch bù |
| components/ImportStudentsModal.jsx | [DS1] Nhập danh sách sinh viên: dán hoặc chọn file, xem trước, lưu |
| components/SubjectScope.jsx | [ST1] Ô "Áp dụng cho" (ngành, mã môn, khóa, lớp) |
| admin.css, components/MoreFilters.jsx | CSS chung admin (chữ ≥12px, `.table-cards`, `.td-act`, `.panel`); nút "Lọc" gập, ô chọn, ô tìm; Phần 5 `.sb-*` (menu), Phần 6 `.chip`, `.state`, `.stat-row`, `.opt-line`, `.opt-letter`; cuối file `.qr-*` (trang Câu hỏi cần duyệt) |
| ManageCurriculum.jsx, ManageMajors.jsx | Khung chương trình (lọc Ngành + Khóa, không có ô Lớp; nhãn "N lớp", sửa/xóa áp dụng mọi lớp), ngành (ô nhiều khóa + xem trước nhãn); `admin/cohort.js`: `cohortLabel`, `splitCohorts`, `isAllCohorts`, `currentTermOf` (năm/kỳ hiện tại của khóa), `compactCohorts` (gọn danh sách khóa 1 dòng: list/range/more — UI-MJ2) |
| ManageSchedules.jsx | Lịch học/thi của trường, nhập Excel; Báo nghỉ, Xếp lịch bù, Mở lại (NGHI1); `applyCohort` tự chọn Năm/Kỳ hiện tại theo `cohortYears`; nhãn khóa dùng `cohortLabel`; ô Lớp lọc theo `classInfo` (ngành + khóa), cột Lớp khi xem tất cả lớp (SC6); chuyển trang kiểu trang Người dùng (UI-SC6) |
| ManageLibrary.jsx | Học liệu, đề thi Excel; 3 form dùng `SubjectScope` |
| ManageAI.jsx | Cấu hình AI, xóa bộ đệm, thống kê token |
| ManageCommunity.jsx | Kiểm duyệt tin nhắn (làm mới định kỳ), cảnh cáo, khóa |
| ManageStaff.jsx | Nhân sự, duyệt quyền (super admin) |
| ManageSchools.jsx | [PF1] Trường & tên miền (quản trị hệ thống): thẻ trường, đuôi email, cơ sở, thêm trường (hiện mật khẩu tạm 1 lần), tạm ngưng phải gõ mã |
| ManageReports.jsx | [RP1] Báo cáo học tập: lọc ngày/ngành/khóa/lớp, tab Theo lớp/Theo môn/SV ít hoạt động, xuất Excel (fetch + blob) |
| ManageAuditLogs.jsx | [AUD1] Nhật ký quản trị (super admin): tìm, lọc loại/ngày, phân trang 30 |
| ManageQuestionReview.jsx | [QR1] Câu hỏi cần duyệt: tab Bị nghi sai/Đã ẩn, lọc môn, % chọn từng phương án, sửa & phát lại. [UI-QR2] bộ lọc một hàng `.qr-bar` (pills + `.qr-select` + nút tải lại) |
| useBusy.js, components/AdminToast.jsx | Chống bấm trùng, thông báo nổi |

### 3.4 tuna_python/wrr_service.py
- **Đường dẫn:** `POST /api/schedule/wrr`, cùng `/` và `/health`.
- **Trọng số môn:** `0.7·tín chỉ + 2.2·tự đánh giá·khuếch đại + 2.5·(1 − tỉ lệ đúng) + 1.5·sắp thi`. Số tín chỉ do server gửi: `resolveSubjectCredits` trong `schedules.routes.js` tra khung CTĐT (lớp > ngành+khóa > ngành), mặc định 3.
- **Chia ca:** hàm `smooth_weighted_round_robin` (Smooth Weighted Round-Robin).

## 4. Luồng xử lý chính

**Đăng nhập và giữ phiên**
```mermaid
flowchart LR
  A[index.jsx nút Google] --> B[POST /api/auth/student-google-login] --> S[đuôi email -> school_email_domains -> trường]
  S -->|chưa có MSSV| P[needsProfile: nhập MSSV, gửi lại cùng credential] --> B
  S -->|có MSSV| T[JWT 30 ngày -> localStorage token]
  T --> F[config.js gắn Bearer mọi fetch] --> G[middlewares/auth: còn <7 ngày -> X-Renewed-Token; hết hạn -> 401 SESSION_EXPIRED]
```

**Tạo câu hỏi từ tài liệu (ngân hàng theo đoạn)**
```mermaid
flowchart LR
  UI[AIHub/Tasks: questionsForDoc] --> API[POST /api/questions/from-document]
  API --> CH[chunker: chuẩn hóa, chia đoạn, SHA-256] --> SY[questionBank.syncDocument -> doc_index, doc_chunks]
  SY --> PK[pickQuestions: advisory lock, câu chưa làm theo chunk_hash]
  PK -->|đủ| R[trả câu]
  PK -->|thiếu| AI[gemini theo lô ≤12.000 ký tự, ≤4 lượt] --> Q[(questions)] --> R
  R --> AT[POST /api/exams/attempt -> quiz_answer_attempts -> suspect nếu ≥20 lượt & <10% đúng]
```

**Nhiệm vụ hằng ngày (hệ dựa trên luật)**
```mermaid
flowchart LR
  H[HomeSection] --> P[POST /api/student/recommendations] --> FA[rules/facts.buildFacts] --> EN[rules/engine.run R1–R6]
  EN --> H2[focus quiz/flashcard/urgent + Vì sao, lưu tuna_today_focus_ngày]
  EN --> W[weights -> schedules generate-wrr-plan dự phòng]
```

**Học liệu của admin**
```mermaid
flowchart LR
  ML[ManageLibrary] --> UP[POST /api/library/batch, PUT /:id] --> EX[extractText] --> LT[(chunk_texts)]
  EX --> SD[syncDocument lib:id + chuyển câu đoạn sửa nhẹ] --> PG[pregenerateForLibrary chạy nền, chỉ khi pregenerate=true]
```

**Cộng đồng**
```mermaid
flowchart LR
  CS[ChatSection] --> PM[POST /api/community/messages] --> DB[(community_messages)] --> E1[io: receive_message, admin_new_message]
  AD[ManageCommunity] --> DEL[DELETE /api/admin/community/messages/:id, warn, lock] --> E2[io: message_deleted, user_warned, user_locked]
  E1 & E2 --> CS
```

## 5. API / Routes
Ký hiệu quyền: **U** = sinh viên đã đăng nhập, **A** = admin/giảng viên, **SA** = super admin, — = công khai.

| Tiền tố | Route (method path [quyền]) | File |
|---|---|---|
| /api/auth | POST student-google-login, admin-password-login, admin-google-login, admin-request-access, admin-request-reset-password [—] | auth.routes |
| /api/student | POST /link, GET /profile/:userId, GET /notifications, GET /progress, POST /recommendations [U] | student.routes |
| /api/documents | GET /, POST /, DELETE /:id [U] | documents.routes |
| /api/tasks | GET /, POST /, DELETE /:id, DELETE / [U] | tasks.routes |
| /api/questions | POST /from-document [U] | questions.routes |
| /api/exams | GET /admin/list, GET /admin/:id, POST /admin/create, PATCH /admin/:id/toggle, DELETE /admin/:id [A]; POST /attempt, GET /:id [U] | exams.routes |
| /api/library | GET /, GET /curriculum-sync-subjects, GET /majors [—]; GET /subject-scopes (?name, code), POST /batch, PUT /:id, PATCH /:id/toggle-status, DELETE /:id, POST /exams/upload-excel [A] | library.routes |
| /api/community (+ /api/admin/community) | GET /categories [—]; GET /messages/:category, POST /messages, POST /messages/recall, GET /user-status/:userId [U]; GET /messages, DELETE /messages/:id, POST /messages/bulk-delete, POST /user/warn, /user/lock, /user/unlock [A] | community.routes |
| /api/users (+ /api/admin/users) | GET /, GET /pending, POST /verify, POST /verify-all (`userIds`), POST /import (`save: true` mới ghi), POST /import/read-file, POST /:id/profile-request (`action`, `at`), PUT /:id, DELETE /:id [A]; GET /class-info, GET /profile-options, POST /sync (bắt buộc cohort), /student/link (hồ sơ đã duyệt: chỉ ghi yêu cầu sửa), DELETE /me/profile-request, PUT·DELETE /me/avatar [U]; GET /avatar/:id [—] | users.routes |
| /api/admin/staff | GET·POST /, PUT·DELETE /:id, PATCH /:id/toggle, GET /access-requests, /password-resets, /notifications, POST /approve-access, /approve-reset-password [SA] | staff.routes |
| /api/admin/questions | GET / (?status=suspect\|hidden, subject, page), PUT /:id, PATCH /:id/status [A] | questionReview.routes |
| /api/admin/reports | GET / , GET /export (?days, faculty, cohort, className) [A] | reports.routes |
| /api/platform | GET /me [A]; GET·POST /schools, PUT /schools/:id, PATCH /schools/:id/active, POST /schools/:id/domains, DELETE /domains/:id, POST /schools/:id/campuses, PUT /campuses/:id [quản trị hệ thống] | platform.routes |
| /api/admin | GET /stats, POST /toggle-ai [A]; GET /audit-logs (?q, action, from, to, page) [SA] | admin.routes |
| /api/admin/ai, /api/ai, /api | GET stats, POST toggle, PUT settings, POST clear-cache [A]; POST /generate, POST /daily-quiz/generate [U]; GET /bank-questions [—] | ai.routes |
| /api/curriculum | GET /meta-options, GET / [—]; POST /upload-excel, POST·PUT·DELETE /subject[/:id] [A] | curriculum.routes |
| /api/majors | GET / [—]; POST, PUT /:id, DELETE /:id [A] | major.routes |
| /api/courses | GET /search (?q, scope, className), GET /, POST /, DELETE /:id [U]; GET /admin (?status, userId), POST /admin, PATCH·DELETE /admin/:id [A] | courses.routes |
| /api/timelines | GET /, POST /, PUT /:id, DELETE /:id [U] | timelines.routes |
| /api/streak, /api | GET /leaderboard (= /top/ranks), GET /:userId [—]; POST /check-in [U] | streak.routes |
| /api/schedules, /api | GET /student-schedule, POST /, DELETE /:id, POST /ocr-parse, /bulk-import (trả added, updated, skipped), /generate-wrr-plan (= /timelines/generate-wrr-plan), /streak/complete [U]; GET /admin/list, /admin/meta-options, /available-subjects, POST /admin/upload-excel, /admin/create, PUT·DELETE /admin/:id, POST·DELETE /admin/:id/cancel, POST /admin/:id/makeup [A]; GET /streak/:userId [—] | schedules.routes |
| /api/notifications | GET /push/key, POST /push/subscribe, /push/unsubscribe [U] | notifications.routes |

**Sự kiện Socket.IO**
- Client gửi: `join_room`, `leave_room`, `send_message`, `recall_message`, `typing`, `stop_typing`, `admin_warn_user`.
- Server phát:
  - tin nhắn: `receive_message`, `admin_new_message`, `message_recalled`, `message_deleted`;
  - người dùng: `user_typing`, `user_stop_typing`, `user_warned`, `admin_warning_received`, `user_locked`, `user_unlocked`, `student_profile_updated`;
  - giới hạn và xác thực: `rate_limited`, `auth_required`.

## 6. Database (PostgreSQL)
Cấu trúc đầy đủ nằm trong `tuna_server/tests/schema.sql`. Các bảng bổ sung được tạo trong `config/migrations.js`.

| Bảng | Cột chính | Quan hệ |
|---|---|---|
| users | email, role, student_code, class_name, cohort (K23, SV tự chọn), faculty, xp_points, current_streak, longest_streak, is_locked, lock_until, warning_count, otp_code, otp_expires_at, avatar_version, profile_request (JSONB: status pending/rejected, at, changes; chỉ có khi đã duyệt) | gốc của hầu hết bảng |
| user_avatars (mig) | user_id, mime, dữ liệu ảnh | 1–1 users |
| schedules | schedule_scope (academic/personal), user_id, faculty_major, class_name, title, schedule_type (study/exam/…), day_of_week 2–8, specific_date, start/end_period; b4: cancelled_at, cancel_reason, cancelled_by, makeup_of (UNIQUE) | n–1 users; makeup_of -> schedules |
| student_notifications (b4) | user_id, schedule_id, type cancelled/restored/makeup, title, body, created_at (dọn sau 60 ngày) | n–1 users, schedules |
| push_subscriptions (b4) | user_id, endpoint UNIQUE, p256dh, auth | n–1 users |
| schedule_classes (b1) | schedule_id, class_name (UNIQUE cặp), faculty_major, cohort, curriculum_plan_id | n–1 schedules, curriculum_plans |
| student_courses (b1) | user_id, subject_name (UNIQUE cặp), subject_code, class_name (trống khi da_hoc), reason hoc_vuot/hoc_lai/cai_thien/da_hoc, status pending/approved/rejected | n–1 users |
| learning_timelines | user_id, subject, timeline_date, time_slot, task_type, is_completed | n–1 users |
| streak_logs | user_id, activity_date (UNIQUE theo user), xp_earned | n–1 users |
| user_documents | id (chuỗi), user_id, name, subject, content | n–1 users |
| admin_library_resources | faculty_majors[], subject_name, resource_type doc/video, title, download_url, is_published, related_codes[] (b1) | doc_index lib:id |
| doc_index (mig) | doc_key (`user:<id>`, `lib:<id>`, `content:<sha>`), owner_user_id, visibility, doc_hash | 1–n doc_chunks |
| doc_chunks (mig) | (doc_key, position), chunk_hash | n–1 chunk_texts |
| chunk_texts (mig) | chunk_hash, text (chỉ của tài liệu công khai) | |
| questions | subject, difficulty, question, options, answer, explain, flashcard_data, chunk_hash, kind, prompt_version, status (active/suspect), visibility, origin (legacy/ai/carried) | liên kết logic qua chunk_hash |
| quiz_answer_attempts | user_id, question_id, subject, is_correct | n–1 users, questions |
| exam_tests, exam_test_items | đề thi (faculty_majors[], related_codes[] từ b1); (exam_id, question_id) UNIQUE | n–n questions |
| ai_tasks | id, user_id, feature_id, content_hash (bộ đệm), status, result_data, is_daily, daily_date, hidden_in_history | n–1 users |
| ai_token_logs, system_ai_settings | token theo lần gọi; hạn mức 15000/ngày, cache_ttl_hours 24 | |
| community_messages | user_id, category, content, image_url, reply_to, is_anonymous, is_recalled | n–1 users |
| faculty_majors, academic_cohorts, curriculum_plans, student_course_grades | ngành (applied_cohort VARCHAR(255): danh sách khóa hoặc ALL), khóa + năm nhập học, khung CTĐT, điểm | |
| admin_audit_logs | nhật ký quản trị | |

## 7. Biến môi trường (chỉ tên)
- **tuna_server:**
  - CSDL: `DATABASE_URL` hoặc `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, kèm `PGSSLMODE`;
  - xác thực: `JWT_SECRET`, `GOOGLE_CLIENT_ID` (nhiều ID cách dấu phẩy), `PLATFORM_ADMIN_EMAILS` (quản trị hệ thống, cách dấu phẩy);
  - dịch vụ ngoài: `GEMINI_API_KEY`, `WRR_SERVICE_URL` (`BREVO_API_KEY`, `SMTP_USER` không còn dùng từ GG-LOGIN1);
  - thông báo đẩy: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (tùy chọn);
  - CORS: `ALLOWED_ORIGINS`, `ALLOW_ONRENDER_ORIGINS`;
  - chạy: `PORT`, `NODE_ENV`, `DEBUG_AUTH`;
  - chỉ dùng khi kiểm thử: `QA_DB_HOST`, `QA_DB_PORT`, `QA_DB_NAME`, `QA_DB_USER`, `QA_DB_PASSWORD`, `QA_PORT`.
- **tuna_zalo:** `VITE_API_BASE`, `VITE_GOOGLE_CLIENT_ID`.
- **tuna_admin:** `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`.
- **tuna_python:** `PORT`, `WRR_ALLOWED_ORIGINS`.

## 8. Quy ước & lưu ý
- **Quy trình làm việc:**
  - đề xuất trước, chờ người dùng gõ "Duyệt" rồi mới sửa;
  - sau mỗi lần sửa, ghi `README.md`, `ghichu.txt`, `giaithich.txt` (đánh số mục tiếp theo) và cập nhật file này;
  - chỉ commit trên máy, người dùng tự push;
  - không commit `vibe_code/`.
- **Bảo mật:**
  - không đọc `.env`;
  - chỉ kiểm thử trên CSDL riêng (tên có chữ "test"), không chạm CSDL thật.
- **Giao diện web sinh viên:**
  - nạp đồng thời Tailwind và Bootstrap, nên các class như `px-5` của Bootstrap đè lên Tailwind;
  - muốn chắc chắn thì dùng giá trị cụ thể như `px-[20px]`;
  - không trộn class `badge` của Bootstrap với màu chữ Tailwind (badge ép chữ trắng, cấm xuống dòng);
- **Dấu hoàn thành nhiệm vụ ngày:** trắc nghiệm `daily_quiz_completed_*`, lật thẻ `daily_flash_completed_*` (qua `getDaily`); mỗi nhiệm vụ chỉ đọc dấu của chính nó.
- **Ngày giờ:**
  - cột DATE trả qua API phải dùng `TO_CHAR(col, 'YYYY-MM-DD')`; client so khớp chuỗi ngày (lỗi DQ1);
  - server và CSDL chạy giờ UTC;
  - mọi phép tính "hôm nay" phải dùng `TODAY_VN` trong `config/streak.js`.
- **Route gắn nhiều tiền tố:**
  - một số router gắn ở nhiều tiền tố (`/api` và `/api/xxx`) để tương thích client cũ;
  - khi thêm route, kiểm tra cả hai đường dẫn.
- **Quyền truy cập dữ liệu:**
  - quyền lấy từ JWT (`getAuthUserId`), không tin `x-user-id` hay `userId` do client gửi lên;
  - khi đọc hoặc sửa tài nguyên phải lọc theo `user_id`, nếu không sẽ thành lỗi IDOR (đã có test TC-I).
- **Ngân hàng câu hỏi:**
  - câu từ tài liệu riêng không được lọt vào bài theo môn;
  - mọi truy vấn ngân hàng chung phải dùng `PUBLIC_BANK_SQL`.
- **Nợ kỹ thuật đã biết:**
  - đọc lịch "của sinh viên" ở server phải dùng `ownScheduleFilter` (rules/facts.js): lịch chung theo ngành + khóa SV khai (đã duyệt); hồ sơ chưa có khóa thì theo dữ liệu lớp;
  - không suy luận khóa/lớp từ MSSV (quy ước mã khác nhau giữa các trường);
  - đọc `faculty_majors.applied_cohort` luôn qua `splitCohorts`/`isAllCohorts` (rules/facts.js); hiển thị khóa bằng `cohortLabel` ("Khóa 2023"), giá trị lưu vẫn "K23";
  - lịch lưu trong máy (`user_custom_schedules`) phải xóa mỗi khi hồ sơ đổi; thêm nơi đọc lịch mới thì đọc qua key này;
  - file học liệu lưu trên ổ đĩa Render và có thể mất khi máy khởi động lại (chữ và câu hỏi vẫn còn trong CSDL);
  - [DEP1] đã gỡ thư viện không dùng (`nodemailer`; `pdfjs-dist`, `dotenv`, `cross-env`, `postcss-cli`, `postcss-preset-env`; `multer`, `xlsx` của admin). `socket.io-client` của server chỉ bộ test dùng nên nằm ở devDependencies. PDF ở web tải pdf.js từ CDN (`window.pdfjsLib`), không qua npm.
- **Kiểm tra sau khi xóa code:** chạy ESLint `no-undef` để bắt biến chưa định nghĩa (build Vite không bắt lỗi này).

## 9. Tra cứu nhanh: "muốn sửa X thì mở file nào"
- **Đăng nhập Google của sinh viên, nhận trường theo email** → `tuna_server/routes/auth.routes.js` (`student-google-login`), `utils/googleAuth.js`, `tuna_zalo/src/pages/index/index.jsx`; đuôi email của trường ở bảng `school_email_domains` (thêm bằng SQL)
- **Tách dữ liệu theo trường, thêm bảng mới** → `config/db.js`, `scripts/a2_tach_du_lieu.sql`: bảng mới phải bật RLS + cấp quyền `tuna_app` (TC-IS04 bắt nếu quên); việc chạy nền ngoài request phải bọc `runAsSchool`/`runAsUser`
- **Nâng cấp CSDL thật** → chạy tay trong Supabase: `scripts/b1_lop_ghep_mon_hoc.sql` (bắt buộc trước server mới; chạy lại sau mỗi lần chạy lại a2), `b4_bao_nghi_thong_bao.sql` (bắt buộc, sau b1), `b5_nhac_lich_doi_lich.sql` (bắt buộc, sau b4), `b2_noi_lai_lich_cu.sql`, `b3_ra_soat_chi_doc.sql` (chỉ đọc); `schoolSetupProblem` (config/db.js) chặn khởi động khi thiếu
- **Học vượt, học lại, học cùng lớp khác** → `routes/courses.routes.js`, `coursePlan`/`ownScheduleFilter` (rules/facts.js), `StudentCourses.jsx`, `CourseRequests.jsx`
- **Báo nghỉ, học bù, thông báo đẩy** → `routes/schedules.routes.js` (`/cancel`, `/makeup`), `utils/classNotices.js`, `utils/push.js`, `CancelSessionModal.jsx`, `StudentAlerts.jsx`, `services/push.js`, `sw.js`; nơi nào đọc `schedules` để nhắc học hay kiểm trùng phải loại `cancelled_at IS NOT NULL`
- **Một buổi nhiều lớp** → `utils/sharedClasses.js`, `ManageSchedules.jsx`, `ClassPicker.jsx`
- **Nhắc thi, nhắc chuỗi, báo đổi lịch** → `utils/reminders.js`, `routes/schedules.routes.js` (PUT admin), `scripts/b5_nhac_lich_doi_lich.sql`
- **Làm đề, tính điểm** → `ExamPlayer.jsx`, `LibraryModal.jsx`, `services/aiService.js` (`recordQuizAnswers`), `routes/exams.routes.js`
- **Mở app khi mất mạng** → `public-web/sw.js`, `services/offline.js`, `ScheduleModal.jsx` (`readScheduleCache`)
- **Học liệu/đề dành cho ngành, lớp nào** → `utils/subjectScope.js`, `SubjectScope.jsx`
- **Thêm trường, đuôi email, cơ sở** → `routes/platform.routes.js`, `tuna_admin/src/admin/ManageSchools.jsx`; quyền: `PLATFORM_ADMIN_EMAILS` + `requirePlatformAdmin`
- **Ghi nhật ký cho thao tác admin mới** → gọi `logAdmin` (`utils/audit.js`); xem ở `ManageAuditLogs.jsx`
- **Câu hỏi bị nghi sai (ngưỡng, duyệt)** → ngưỡng ở `routes/exams.routes.js` (`SUSPECT_*`), duyệt ở `routes/questionReview.routes.js`, `ManageQuestionReview.jsx`
- **Thêm mục menu admin** → `menuTree` + `GROUP_OF` trong `AdminLayout.jsx`
- **Hết phiên / gia hạn token** → `tuna_server/middlewares/auth.js`, `tuna_zalo/src/config.js`, `services/session.js`
- **Nhiệm vụ Trang chủ, dòng "Vì sao"** → `HomeSection.jsx`, `tuna_server/routes/student.routes.js` (recommendations)
- **Thêm hoặc đổi luật gợi ý** → `tuna_server/rules/studyRules.js` (không cần sửa `engine.js`); sự kiện đầu vào nằm trong `rules/facts.js`
- **Tạo trắc nghiệm / thẻ ghi nhớ từ tài liệu** → `services/aiService.js` (`questionsForDoc`), `routes/questions.routes.js`, `utils/questionBank.js`
- **Cách chia đoạn, ngưỡng độ dài** → `utils/chunker.js`
- **Đổi mô hình hoặc prompt Gemini** → `utils/gemini.js`; prompt sinh câu theo đoạn ở `utils/questionBank.js`; các chức năng AI khác ở `routes/ai.routes.js`
- **Hạn mức token, bộ đệm AI** → `utils/aiQuota.js`, `routes/ai.routes.js`, `tuna_admin/src/admin/ManageAI.jsx`
- **Làm bài, chấm điểm, câu nghi sai** → `TasksSection.jsx`, `routes/exams.routes.js` (`/attempt`)
- **Học liệu của trường** → `tuna_admin/.../ManageLibrary.jsx`, `routes/library.routes.js`, `utils/extractText.js`, `tuna_zalo/src/components/LibraryModal.jsx`
- **Thời khóa biểu, lịch thi** → `components/ScheduleModal.jsx`, `routes/schedules.routes.js`, `tuna_admin/.../ManageSchedules.jsx`
- **Lộ trình tự học WRR** → `TimelinePage.jsx`, `routes/schedules.routes.js` (`generate-wrr-plan`), `tuna_python/wrr_service.py`, `routes/timelines.routes.js`
- **Chuỗi, XP, bảng xếp hạng** → `StreakLeaderboardSection.jsx`, `routes/streak.routes.js`, `config/streak.js`
- **Chuông thông báo** → `components/NotificationModal.jsx`, `Header.jsx`, `routes/student.routes.js` (`/notifications`)
- **Chat cộng đồng** → `ChatSection.jsx`, `routes/community.routes.js`, `sockets/chat.socket.js`; phía admin ở `ManageCommunity.jsx`
- **Ảnh đại diện** → `services/avatar.js`, `ProfileSection.jsx`, `routes/users.routes.js` (`/me/avatar`), bảng `user_avatars`
- **Duyệt sinh viên, quản lý người dùng** → `ManageUsers.jsx`, `routes/users.routes.js`; nhập một lượt: `ImportStudentsModal.jsx`, `utils/studentImport.js`; duyệt một lượt, cảnh báo lớp: `utils/pendingStudents.js`; yêu cầu sửa hồ sơ: `utils/profileRequest.js`, `ProfileSection.jsx`
- **Nhân sự, phân quyền admin** → `ManageStaff.jsx`, `routes/staff.routes.js`, `middlewares/auth.js` (`requireRole`)
- **Giao diện trang đăng nhập** → sinh viên: `pages/index/index.jsx` (`LoginRoute`) + `app.scss` (`.login-*`); admin: `AdminLogin.jsx` + `admin.css` (`.lg-*`)
- **Cỡ chữ, tên dài, chiều cao nút (web sinh viên)** → `tuna_zalo/src/css/app.scss` (`.wrap-name`, `.more-info`, quy tắc 40px)
- **Khung CTĐT, ngành** → `ManageCurriculum.jsx`, `ManageMajors.jsx`, `routes/curriculum.routes.js`, `routes/major.routes.js`
- **Thêm bảng hoặc cột** → `config/migrations.js` (tạo khi khởi động) và `tests/schema.sql` (cho bộ kiểm thử)
- **Thêm test API** → `tuna_server/tests/qa.harness.js` (hàm `check('TC-xx', …)`), phần đào tạo/học ghép ở `qa.study.js`
- **Hộp xác nhận, thông báo nổi** → `components/ConfirmSheet.jsx`, `AppToast.jsx`; admin dùng `components/AdminToast.jsx`, `useBusy.js`
