# Bộ kiểm thử QA – tuna_server

Chạy các router thật của server trên một **CSDL PostgreSQL kiểm thử riêng**, dữ liệu giả lập 100%.
Không nạp `.env`, không dùng `DATABASE_URL`. Bộ test sẽ **TRUNCATE** các bảng nên tên CSDL bắt buộc chứa chữ `test`.

## Chuẩn bị (một lần)

```bash
createdb -p 55432 -U tester tunatest     # hoặc bất kỳ CSDL trống nào có tên chứa "test"
```

Bảng được tạo tự động từ `tests/schema.sql` khi CSDL còn trống.

## Chạy

```bash
# Git Bash / Linux / macOS
QA_DB_USER=tester QA_DB_NAME=tunatest QA_DB_PORT=55432 npm run test:qa

# PowerShell
$env:QA_DB_USER="tester"; $env:QA_DB_NAME="tunatest"; $env:QA_DB_PORT="55432"; npm run test:qa
```

Biến tùy chọn: `QA_DB_HOST` (mặc định 127.0.0.1), `QA_DB_PASSWORD`, `QA_PORT` (cổng HTTP tạm, mặc định 5997).

Chạy nhanh hơn: chia thành 6 phần bằng `QA_ONLY=core|chat|modules|modules2|study|notices`. Mỗi phần phải có **CSDL riêng và cổng riêng** thì mới chạy song song được:

```bash
QA_ONLY=study QA_PORT=5996 QA_DB_USER=tester QA_DB_NAME=tunatest_study QA_DB_PORT=55432 npm run test:qa
```

## Phạm vi (384 test case)

| Nhóm | Ví dụ |
|---|---|
| Đúng (Happy path) | Thêm ca tự học, xem hồ sơ/trạng thái của chính mình, bảng xếp hạng |
| Biên | Token Google sai/hết hạn, MSSV ký tự lạ, tên 5.000 ký tự, ngày 2026-13-45, thời lượng âm, JSON hỏng |
| Phân quyền | Token giả / alg=none / tự sửa role, SV gọi API admin, token của tài khoản đã xoá |
| IDOR | SV B sửa/xoá/xem dữ liệu của SV A, dò hồ sơ theo email/MSSV |
| Bảo mật | SQL Injection, XSS trong chat, ảnh `javascript:`, email Google ngoài trường hoặc của admin |
| Rò rỉ | Không trả mật khẩu băm/otp_code, không lộ câu lỗi PostgreSQL, che MSSV trên bảng xếp hạng |
| Bấm trùng | Đăng nhập Google lần đầu 3 lần đồng thời, điểm danh 5 lần/giây, thêm ca học ×3, gửi 6 tin/giây |
| Báo nghỉ & thông báo (`qa.notices.js`) | Báo nghỉ, học bù, mở lại, đúng người nhận, không lẫn trường, bấm trùng, thiết bị nhận tin đẩy (không gửi ra ngoài) |
| App sinh viên (`qa.notices.js`, TC-AP) | Xóa lịch cá nhân, lọc tin học liệu, báo đổi lịch, nhắc thi và nhắc chuỗi không trùng, tiến độ 30 ngày, CSDL lỗi khi tải lịch |
| Danh sách sinh viên & lịch cá nhân (`qa.students.js`, chạy cùng phần study) | Dán nhiều dạng, file Excel/CSV, phân loại từng dòng, phân quyền, bấm trùng, đăng nhập lần đầu, chưa duyệt chỉ thấy lịch tự thêm, ẩn buổi trùng |
| Đào tạo & học ghép (`qa.study.js`) | Nạp lại khung không mất lịch, đổi tên ngành, đề trùng câu, buổi nhiều lớp, học liệu nhiều ngành, học vượt/học lại |
