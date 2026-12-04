// tests/seed/school.js
// [SEED2] Dữ liệu đào tạo "như thật" cho bộ dữ liệu test:
//  - Khung CTĐT đủ 4 năm của 4 ngành (danh sách môn lấy từ dữ liệu đào tạo của trường do người dùng cung cấp)
//  - 8 lớp đang học, mỗi lớp ở đúng học kỳ hiện tại theo khóa (K23 năm 4, K24 năm 3, K25 năm 2, K26 năm 1)
//    [SEED4] thêm CNTT2311 (CNTT K23) và KTPM2411 (KTPM K24)
//  - Thời khóa biểu 15 tuần: mỗi môn cố định thứ/ca/phòng/giảng viên, thực hành 2 tuần/lần, nghỉ lễ + học bù,
//    thi giữa kỳ tuần tới, thi cuối kỳ tuần 16-17. Tự kiểm tra: lớp / giảng viên / phòng không bị trùng giờ.
// Mọi ngày học được biểu diễn bằng (tuần w, thứ d): w = 0 là tuần hiện tại, d = 2 (Thứ Hai) .. 8 (Chủ nhật).

// [năm, kỳ, tên môn, tín chỉ, độ khó]
const PROGRAMS = {
  HTTT: [
    [1, 1, 'Nhập môn Hệ thống thông tin', 3, 1.0], [1, 1, 'Tin học đại cương', 3, 1.0], [1, 1, 'Toán cao cấp 1', 3, 1.3], [1, 1, 'Triết học Mác - Lênin', 3, 1.0],
    [1, 2, 'Cơ sở lập trình C/C++', 4, 1.5], [1, 2, 'Đại số tuyến tính', 3, 1.3], [1, 2, 'Toán rời rạc', 3, 1.4], [1, 2, 'Kinh tế chính trị Mác - Lênin', 2, 1.0],
    [1, 3, 'Kỹ năng mềm', 2, 1.0], [1, 3, 'Tiếng Anh chuyên ngành 1', 3, 1.2],
    [2, 1, 'Cơ sở dữ liệu (Database)', 3, 1.5], [2, 1, 'Cấu trúc dữ liệu và giải thuật', 4, 1.7], [2, 1, 'Kiến trúc máy tính & HĐH', 3, 1.4], [2, 1, 'Xác suất thống kê', 3, 1.3],
    [2, 2, 'Hệ quản trị cơ sở dữ liệu', 3, 1.5], [2, 2, 'Phân tích thiết kế hệ thống', 4, 1.6], [2, 2, 'Lập trình hướng đối tượng (OOP)', 3, 1.4], [2, 2, 'Mạng máy tính cơ bản', 3, 1.3],
    [2, 3, 'Thực tập cơ sở HTTT', 2, 1.2], [2, 3, 'Pháp luật đại cương', 2, 1.0],
    [3, 1, 'Phát triển ứng dụng Web', 3, 1.5], [3, 1, 'Hệ thống thông tin doanh nghiệp (ERP)', 3, 1.6], [3, 1, 'Khai phá dữ liệu (Data Mining)', 3, 1.7], [3, 1, 'Quản trị dự án CNTT', 3, 1.2],
    [3, 2, 'Kho dữ liệu & Kinh doanh thông minh (BI)', 3, 1.6], [3, 2, 'Kiểm thử phần mềm', 3, 1.3], [3, 2, 'Điện toán đám mây', 3, 1.4], [3, 2, 'An toàn hệ thống thông tin', 3, 1.5],
    [3, 3, 'Chuyên đề doanh nghiệp', 2, 1.1], [3, 3, 'Đồ án chuyên ngành HTTT', 3, 1.8],
    [4, 1, 'Hệ thống phân tán', 3, 1.8], [4, 1, 'Trí tuệ nhân tạo (AI)', 3, 1.8], [4, 1, 'Phát triển ứng dụng IoT', 3, 1.6], [4, 1, 'Blockchain căn bản', 3, 1.7], [4, 1, 'Thực tập tốt nghiệp', 4, 1.4],
    [4, 2, 'Khóa luận tốt nghiệp / Đồ án tốt nghiệp', 10, 2.0],
    [4, 3, 'Hoàn thành các học phần bổ sung', 2, 1.0],
  ],
  CNTT: [
    [1, 1, 'Nhập môn Tin học', 3, 1.0], [1, 1, 'Giải tích', 3, 1.4], [1, 1, 'Vật lý đại cương', 3, 1.3], [1, 1, 'Pháp luật đại cương', 2, 1.0],
    [1, 2, 'Kỹ thuật lập trình', 4, 1.6], [1, 2, 'Toán rời rạc', 3, 1.4], [1, 2, 'Đại số tuyến tính', 3, 1.3], [1, 2, 'Triết học Mác - Lênin', 3, 1.0],
    [1, 3, 'Kỹ năng giao tiếp', 2, 1.0], [1, 3, 'Tiếng Anh đại cương', 3, 1.1],
    [2, 1, 'Cấu trúc dữ liệu và giải thuật', 4, 1.8], [2, 1, 'Cơ sở dữ liệu', 3, 1.4], [2, 1, 'Kiến trúc máy tính', 3, 1.4], [2, 1, 'Lý thuyết đồ thị', 3, 1.5],
    [2, 2, 'Lập trình hướng đối tượng', 3, 1.4], [2, 2, 'Mạng máy tính', 3, 1.3], [2, 2, 'Hệ điều hành', 3, 1.5], [2, 2, 'Xác suất thống kê ứng dụng', 3, 1.3],
    [2, 3, 'Thực hành mạng và hệ thống', 2, 1.2],
    [3, 1, 'Lập trình Web & Ứng dụng', 3, 1.4], [3, 1, 'Trí tuệ nhân tạo', 3, 1.7], [3, 1, 'Phân tích và thiết kế thuật toán', 3, 1.8], [3, 1, 'An toàn mạng', 3, 1.5],
    [3, 2, 'Lập trình thiết bị di động', 3, 1.4], [3, 2, 'Điện toán đám mây', 3, 1.4], [3, 2, 'Hệ quản trị CSDL chuyên sâu', 3, 1.6], [3, 2, 'Xử lý ảnh', 3, 1.7],
    [3, 3, 'Đồ án chuyên ngành CNTT', 3, 1.8],
    [4, 1, 'Công nghệ dữ liệu lớn (Big Data)', 3, 1.8], [4, 1, 'Thực tập tốt nghiệp tại doanh nghiệp', 4, 1.4],
    [4, 2, 'Khóa luận / Đồ án tốt nghiệp', 10, 2.0],
    [4, 3, 'Tổng kết tốt nghiệp', 2, 1.0],
  ],
  KTPM: [ // ngành 2 kỳ/năm: môn kỳ 3 trong dữ liệu gốc được xếp vào kỳ 2 của năm đó
    [1, 1, 'Nhập môn Kỹ thuật phần mềm', 3, 1.0], [1, 1, 'Tin học đại cương', 3, 1.0], [1, 1, 'Toán giải tích', 3, 1.4], [1, 1, 'Tiếng Anh chuyên ngành', 3, 1.2],
    [1, 2, 'Nhập môn Lập trình', 4, 1.5], [1, 2, 'Toán rời rạc', 3, 1.4], [1, 2, 'Đại số tuyến tính', 3, 1.3], [1, 2, 'Kỹ năng làm việc nhóm', 2, 1.0], [1, 3, 'Cơ sở kỹ thuật phần mềm', 2, 1.1],
    [2, 1, 'Lập trình hướng đối tượng (Java/C#)', 4, 1.5], [2, 1, 'Cơ sở dữ liệu', 3, 1.4], [2, 1, 'Cấu trúc dữ liệu & Giải thuật', 4, 1.8], [2, 1, 'Kiến trúc máy tính', 3, 1.3],
    [2, 2, 'Nhập môn Công nghệ phần mềm', 3, 1.3], [2, 2, 'Thiết kế giao diện UI/UX', 3, 1.2], [2, 2, 'Mạng máy tính', 3, 1.3], [2, 2, 'Mô hình hóa phần mềm (UML)', 3, 1.5], [2, 3, 'Thực hành dự án phần mềm cơ bản', 2, 1.3],
    [3, 1, 'Phát triển phần mềm hướng dịch vụ (SOA)', 3, 1.6], [3, 1, 'Kiểm thử và đảm bảo chất lượng phần mềm (QA/QC)', 3, 1.4], [3, 1, 'Phát triển Web Fullstack', 4, 1.6], [3, 1, 'Quản lý dự án Agile/Scrum', 3, 1.2],
    [3, 2, 'Phát triển ứng dụng di động', 3, 1.4], [3, 2, 'Kiến trúc và thiết kế phần mềm tiên tiến', 3, 1.8], [3, 2, 'DevOps & CI/CD', 3, 1.6], [3, 2, 'Bảo mật phần mềm', 3, 1.5], [3, 3, 'Đồ án chuyên ngành KTPM', 3, 1.8],
    [4, 1, 'Kiến trúc Microservices', 3, 1.8], [4, 1, 'Thực tập doanh nghiệp KTPM', 4, 1.3],
    [4, 2, 'Khóa luận tốt nghiệp KTPM', 10, 2.0], [4, 3, 'Bảo vệ đồ án', 2, 1.0],
  ],
  ANM: [
    [1, 1, 'Nhập môn An toàn thông tin', 3, 1.1], [1, 1, 'Tin học cơ sở', 3, 1.0], [1, 1, 'Toán cao cấp', 3, 1.4], [1, 1, 'Pháp luật và Đạo đức trong CNTT', 2, 1.0],
    [1, 2, 'Lập trình C/Python căn bản', 4, 1.5], [1, 2, 'Đại số tuyến tính', 3, 1.3], [1, 2, 'Toán rời rạc & Lý thuyết số', 3, 1.5], [1, 2, 'Mác - Lênin', 3, 1.0],
    [1, 3, 'Kỹ năng nghiên cứu khoa học', 2, 1.0],
    [2, 1, 'Kiến trúc máy tính & Hợp ngữ', 3, 1.6], [2, 1, 'Mạng máy tính nâng cao', 3, 1.4], [2, 1, 'Cơ sở dữ liệu', 3, 1.3], [2, 1, 'Cấu trúc dữ liệu & Giải thuật', 4, 1.8],
    [2, 2, 'Mật mã học cơ sở (Cryptography)', 3, 1.7], [2, 2, 'Hệ điều hành Linux & Quản trị mạng', 3, 1.5], [2, 2, 'An toàn hệ điều hành', 3, 1.4], [2, 2, 'Lập trình mạng', 3, 1.5],
    [2, 3, 'Thực hành phòng thủ mạng căn bản', 2, 1.3],
    [3, 1, 'Kỹ thuật tấn công và phòng thủ (Ethical Hacking)', 4, 1.8], [3, 1, 'Phân tích mã độc (Malware Analysis)', 3, 1.9], [3, 1, 'An toàn mạng không dây & IoT', 3, 1.5], [3, 1, 'Tường lửa và IPS/IDS', 3, 1.5],
    [3, 2, 'Điều tra số và ứng cứu sự cố (Digital Forensics)', 3, 1.7], [3, 2, 'Bảo mật ứng dụng Web', 3, 1.6], [3, 2, 'Kiểm thử xâm nhập (Penetration Testing)', 4, 1.8], [3, 2, 'Chính sách an toàn thông tin', 2, 1.2],
    [3, 3, 'Đồ án chuyên ngành An ninh mạng', 3, 1.8],
    [4, 1, 'Bảo mật đám mây', 3, 1.6], [4, 1, 'Thực tập tốt nghiệp An toàn thông tin', 4, 1.3],
    [4, 2, 'Khóa luận tốt nghiệp An ninh mạng', 10, 2.0], [4, 3, 'Hoàn tất chương trình', 2, 1.0],
  ],
};
const PREFIX = { HTTT: 'HT', CNTT: 'CN', KTPM: 'PM', ANM: 'AN' };
// Mã dùng chung với dữ liệu cũ / ngân hàng câu hỏi / học liệu (để điểm và câu hỏi cũ khớp khung CTĐT)
const SHARED_CODES = {
  'Tin học đại cương': 'TT101', 'Toán rời rạc': 'TT102', 'Giải tích': 'TT103', 'Cấu trúc dữ liệu và giải thuật': 'TT201', 'Cấu trúc dữ liệu & Giải thuật': 'TT201',
  'Kỹ năng mềm': 'TT202', 'Cơ sở dữ liệu (Database)': 'HTTT204', 'Cơ sở dữ liệu': 'HTTT204', 'Mạng máy tính cơ bản': 'CNTT205', 'Mạng máy tính': 'CNTT205',
  'Lập trình Web & Ứng dụng': 'CNTT301', 'Phân tích thiết kế hệ thống': 'HTTT305', 'Trí tuệ nhân tạo': 'CNTT302',
};
const ELECTIVE = new Set(['Kỹ năng mềm', 'Kỹ năng giao tiếp', 'Kỹ năng làm việc nhóm', 'Xử lý ảnh', 'Blockchain căn bản', 'Kỹ năng nghiên cứu khoa học', 'Thiết kế giao diện UI/UX']);
const PREREQ = {
  'Cấu trúc dữ liệu và giải thuật': 'Cơ sở lập trình C/C++', 'Cơ sở dữ liệu (Database)': 'Tin học đại cương', 'Hệ quản trị cơ sở dữ liệu': 'Cơ sở dữ liệu (Database)',
  'Phát triển ứng dụng Web': 'Hệ quản trị cơ sở dữ liệu', 'Khai phá dữ liệu (Data Mining)': 'Xác suất thống kê', 'Hệ thống phân tán': 'Mạng máy tính cơ bản',
  'Phát triển ứng dụng IoT': 'Mạng máy tính cơ bản', 'Kho dữ liệu & Kinh doanh thông minh (BI)': 'Khai phá dữ liệu (Data Mining)',
  'Lập trình Web & Ứng dụng': 'Cơ sở dữ liệu', 'Phân tích và thiết kế thuật toán': 'Cấu trúc dữ liệu và giải thuật', 'Trí tuệ nhân tạo': 'Cấu trúc dữ liệu và giải thuật', 'An toàn mạng': 'Mạng máy tính',
  'Lập trình hướng đối tượng (Java/C#)': 'Nhập môn Lập trình', 'Cấu trúc dữ liệu & Giải thuật': 'Nhập môn Lập trình', 'Cơ sở dữ liệu': 'Tin học đại cương',
  'Lập trình C/Python căn bản': 'Tin học cơ sở',
};
// Môn không xếp thời khóa biểu (thực tập ngoài trường)
const NO_TIMETABLE = /Thực tập tốt nghiệp|Thực tập doanh nghiệp|Khóa luận/;
// Môn có buổi thực hành ở phòng máy (2 tuần/lần)
const LAB = new Set(['Phát triển ứng dụng IoT', 'Blockchain căn bản', 'Phát triển ứng dụng Web', 'Khai phá dữ liệu (Data Mining)', 'Lập trình Web & Ứng dụng',
  'Lập trình hướng đối tượng (Java/C#)', 'Cơ sở dữ liệu', 'Cấu trúc dữ liệu & Giải thuật', 'Tin học cơ sở', 'Hệ thống phân tán', 'An toàn mạng',
  'Công nghệ dữ liệu lớn (Big Data)', 'Phát triển Web Fullstack']);

const T = {
  KHOA: 'ThS. Trần Minh Khoa', HA: 'TS. Lê Thu Hà', TU: 'ThS. Nguyễn Đình Tứ', VINH: 'ThS. Võ Thanh Vinh', HANH: 'ThS. Nguyễn Thị Hồng Hạnh',
  NAM: 'TS. Trần Hoàng Nam', TANH: 'ThS. Nguyễn Thúy Anh', QVINH: 'ThS. Phan Quang Vinh',
};
const TEACHER_OF = {
  'Hệ thống phân tán': T.TU, 'Trí tuệ nhân tạo (AI)': T.KHOA, 'Phát triển ứng dụng IoT': T.TU, 'Blockchain căn bản': T.VINH,
  'Phát triển ứng dụng Web': T.HA, 'Hệ thống thông tin doanh nghiệp (ERP)': T.TANH, 'Khai phá dữ liệu (Data Mining)': T.KHOA, 'Quản trị dự án CNTT': T.HANH,
  'Lập trình Web & Ứng dụng': T.HA, 'Trí tuệ nhân tạo': T.NAM, 'Phân tích và thiết kế thuật toán': T.NAM, 'An toàn mạng': T.VINH,
  'Lập trình hướng đối tượng (Java/C#)': T.TANH, 'Cơ sở dữ liệu': T.KHOA, 'Cấu trúc dữ liệu & Giải thuật': T.NAM, 'Kiến trúc máy tính': T.TU,
  'Nhập môn An toàn thông tin': T.VINH, 'Tin học cơ sở': T.QVINH, 'Toán cao cấp': T.QVINH, 'Pháp luật và Đạo đức trong CNTT': T.HANH,
  // [SEED4] môn học kỳ hiện tại của 2 lớp thêm: CNTT2311 (K23 năm 4) và KTPM2411 (K24 năm 3)
  'Công nghệ dữ liệu lớn (Big Data)': T.NAM, 'Phát triển phần mềm hướng dịch vụ (SOA)': T.TANH,
  'Kiểm thử và đảm bảo chất lượng phần mềm (QA/QC)': T.KHOA, 'Phát triển Web Fullstack': T.HA, 'Quản lý dự án Agile/Scrum': T.HANH,
};
// Phòng cố định theo môn (lấy từ thời khóa biểu gốc của lớp HTTT2311); còn lại chọn phòng trống
const ROOM_OF = { 'Phát triển ứng dụng IoT': 'C305', 'Blockchain căn bản': 'C401' };
const LECTURE_ROOMS = ['C201', 'C202', 'C203', 'C301', 'C302', 'B1.201', 'B2.104', 'A2.301'];
const LAB_ROOMS = ['Phòng máy A3', 'Phòng máy A4', 'Phòng máy C306'];
const EXAM_ROOMS = ['Hội trường A', 'Hội trường B', 'Hội trường C', 'Hội trường D', 'Hội trường E', 'Hội trường F'];

const CLASSES = [
  // Tên lớp theo quy ước của trường: <NGÀNH><2 số cuối năm vào><số lớp>, MSSV = <lớp><3 số thứ tự> (vd HTTT2311052)
  { name: 'HTTT2311', major: 'HTTT', cohort: 'K23', adm: 2023, advisor: T.HANH, midterm: 'Phát triển ứng dụng IoT',
    // thời khóa biểu gốc của lớp (dữ liệu người dùng): IoT thứ 6 tiết 6-8 C305, Blockchain thứ 4 tiết 6-8 C401, Sinh hoạt lớp thứ 5 tiết 4
    fixed: { 'Phát triển ứng dụng IoT': [6, 6, 8], 'Blockchain căn bản': [4, 6, 8] }, homeroom: [5, 4, 4, 'C201'] },
  { name: 'HTTT2312', major: 'HTTT', cohort: 'K23', adm: 2023, advisor: T.KHOA, midterm: 'Hệ thống phân tán' },
  { name: 'HTTT2411', major: 'HTTT', cohort: 'K24', adm: 2024, advisor: T.TANH, midterm: 'Phát triển ứng dụng Web' },
  { name: 'CNTT2411', major: 'CNTT', cohort: 'K24', adm: 2024, advisor: T.HA, midterm: 'An toàn mạng', midtermAsGeneral: '2024' },
  { name: 'KTPM2511', major: 'KTPM', cohort: 'K25', adm: 2025, advisor: T.TANH, midterm: 'Cơ sở dữ liệu', homeroomUndated: true },
  { name: 'ANM2611', major: 'ANM', cohort: 'K26', adm: 2026, advisor: T.VINH, midterm: 'Nhập môn An toàn thông tin' },
  // [SEED4] thêm ở CUỐI danh sách để lịch của 6 lớp trên giữ nguyên (bộ xếp lịch chạy lần lượt theo thứ tự lớp)
  { name: 'CNTT2311', major: 'CNTT', cohort: 'K23', adm: 2023, advisor: T.NAM, midterm: 'Công nghệ dữ liệu lớn (Big Data)' },
  { name: 'KTPM2411', major: 'KTPM', cohort: 'K24', adm: 2024, advisor: T.TANH, midterm: 'Phát triển Web Fullstack' },
];
const SEMESTER_START_WEEK = -8; // học kỳ: tuần -8 .. +6 (15 tuần), thi cuối kỳ tuần +7, +8
const STUDY_WEEKS = Array.from({ length: 15 }, (_, i) => SEMESTER_START_WEEK + i);
const HOLIDAY = { w: -5, d: 5 }; // nghỉ lễ: Thứ Năm tuần -5 -> học bù chiều Thứ Bảy

const majorInfo = (MAJORS, key) => MAJORS.find((m) => m.key === key);

/**
 * @param {{ MAJORS: {key, major_code, major_name, semesters_per_year}[], refYear: number }} ctx
 *   refYear: năm của học kỳ 1 năm học hiện tại (vd 2026 cho năm học 2026-2027)
 */
const buildSchool = ({ MAJORS, refYear }) => {
  // ---------- Khung CTĐT ----------
  const plans = [];
  const curOf = {}; // tên lớp -> chỉ số học kỳ hiện tại
  for (const cls of CLASSES) {
    const m = majorInfo(MAJORS, cls.major);
    const spy = m.semesters_per_year;
    const yearNow = refYear - cls.adm + 1;
    curOf[cls.name] = (yearNow - 1) * spy + 1;
    const counters = {};
    const rows = PROGRAMS[cls.major].map(([y, s, name, cr, diff]) => {
      const sem = Math.min(s, spy);
      const idx = (y - 1) * spy + sem;
      const k = `${y}${sem}`;
      counters[k] = (counters[k] || 0) + 1;
      return {
        y, idx, name, cr, diff,
        code: SHARED_CODES[name] || `${PREFIX[cls.major]}${y}${sem}${String(counters[k]).padStart(2, '0')}`,
      };
    });
    let cum = 0;
    rows.sort((a, b) => a.idx - b.idx).forEach((r) => {
      cum += r.cr;
      const pre = PREREQ[r.name] && rows.find((x) => x.name === PREREQ[r.name]);
      plans.push({
        major_code: m.major_code, major_name: m.major_name, cohort: cls.cohort, class_name: cls.name,
        academic_year: `${cls.adm + r.y - 1}-${cls.adm + r.y}`, semester_index: r.idx, semester_name: `Học kỳ ${r.idx}`,
        subject_code: r.code, subject_name: r.name, credits_structure: `${r.cr}(${Math.max(1, r.cr - 1)},1,${r.cr * 2})`, credits: r.cr,
        subject_type: ELECTIVE.has(r.name) ? 'elective' : 'mandatory', difficulty_base: r.diff, prerequisite: pre ? pre.code : null, cumulative_credits: cum,
      });
    });
  }
  const planOf = (cls, name) => plans.find((p) => p.class_name === cls && p.subject_name === name);

  // ---------- Thời khóa biểu ----------
  const occ = new Map(); // "w:d" -> [{classes:Set, teacher, room, sp, ep}]
  const overlap = (a, b) => a.sp <= b.ep && b.sp <= a.ep;
  const clash = (w, d, it) => (occ.get(`${w}:${d}`) || []).find((o) => overlap(o, it) &&
    ((it.teacher && o.teacher === it.teacher) || (it.room && o.room === it.room) || [...it.classes].some((c) => o.classes.has(c))));
  const take = (w, d, it) => { const k = `${w}:${d}`; if (!occ.has(k)) occ.set(k, []); occ.get(k).push(it); };
  const free = (weeks, d, it) => weeks.every((w) => !clash(w, d, it));
  const rows = [];
  const emit = (o) => rows.push(o);
  const classesOfGeneral = (majorKey, cohortKey) => CLASSES.filter((c) => c.major === majorKey && (!cohortKey || c.cohort.slice(-2) === cohortKey)).map((c) => c.name);

  const blocksFor = (cr) => (cr >= 4 ? [[1, 4], [6, 9]] : cr === 3 ? [[1, 3], [6, 8], [7, 9]] : [[4, 5], [9, 10], [1, 2]]);
  const DAYS = [2, 3, 4, 5, 6, 7];

  CLASSES.forEach((cls, ci) => {
    const m = majorInfo(MAJORS, cls.major);
    const subjects = plans.filter((p) => p.class_name === cls.name && p.semester_index === curOf[cls.name] && !NO_TIMETABLE.test(p.subject_name));
    const perDay = {};
    const WEEKDAYS = [2, 3, 4, 5, 6];
    const dayOrder = [...WEEKDAYS.map((_, i) => WEEKDAYS[(i + ci) % WEEKDAYS.length]), 7]; // ưu tiên Thứ 2-6, Thứ Bảy chỉ dùng khi hết chỗ
    for (const p of subjects) {
      const teacher = TEACHER_OF[p.subject_name] || T.QVINH;
      const lab = LAB.has(p.subject_name);
      const fixedPat = cls.fixed && cls.fixed[p.subject_name];
      let chosen = null;
      const tryPattern = (d, sp, ep, room) => {
        if (d === 7 && sp <= 5) return false; // sáng Thứ Bảy để thi
        if ((perDay[d] || 0) >= 2) return false;
        const it = { classes: new Set([cls.name]), teacher, room, sp, ep };
        return free(STUDY_WEEKS, d, it) ? it : false;
      };
      const roomsFor = ROOM_OF[p.subject_name] ? [ROOM_OF[p.subject_name]] : LECTURE_ROOMS;
      if (fixedPat) {
        const [d, sp, ep] = fixedPat;
        const it = tryPattern(d, sp, ep, roomsFor[0]);
        if (!it) throw new Error(`Lịch cố định bị trùng: ${cls.name} ${p.subject_name}`);
        chosen = { d, it };
      }
      for (const d of dayOrder) {
        if (chosen) break;
        for (const [sp, ep] of blocksFor(p.credits)) {
          if (chosen) break;
          for (const room of roomsFor) {
            const it = tryPattern(d, sp, ep, room);
            if (it) { chosen = { d, it }; break; }
          }
        }
      }
      if (!chosen) throw new Error(`Không xếp được lịch: ${cls.name} ${p.subject_name}`);
      perDay[chosen.d] = (perDay[chosen.d] || 0) + 1;
      const base = { faculty_major: m.major_name, class_name: cls.name, cohort: cls.cohort, title: p.subject_name, subject_code: p.subject_code, plan: p, credits: p.credits, teacher_name: teacher };
      // buổi lý thuyết hằng tuần (nghỉ lễ -> học bù chiều Thứ Bảy)
      for (const w of STUDY_WEEKS) {
        if (w === HOLIDAY.w && chosen.d === HOLIDAY.d) {
          const len = chosen.it.ep - chosen.it.sp;
          let made = false;
          // học bù: chiều Thứ Bảy, rồi sáng/chiều Chủ nhật, trong tuần nghỉ hoặc tuần kế tiếp
          for (const [mw, md, sp] of [[w, 7, 6], [w, 7, 7], [w, 8, 1], [w, 8, 6], [w + 1, 7, 6], [w + 1, 7, 7], [w + 1, 8, 1], [w + 1, 8, 6]]) {
            const it = { ...chosen.it, sp, ep: sp + len };
            for (const room of [...roomsFor, ...LECTURE_ROOMS]) {
              const cand = { ...it, room };
              if (!clash(mw, md, cand)) {
                take(mw, md, cand);
                emit({ ...base, w: mw, d: md, sp, ep: sp + len, room, schedule_type: 'study', note: `Học bù buổi Thứ Năm tuần ${w - SEMESTER_START_WEEK + 1} (nghỉ lễ)` });
                made = true; break;
              }
            }
            if (made) break;
          }
          if (!made) throw new Error(`Không xếp được buổi học bù: ${cls.name} ${p.subject_name}`);
          continue;
        }
        take(w, chosen.d, chosen.it);
        emit({ ...base, w, d: chosen.d, sp: chosen.it.sp, ep: chosen.it.ep, room: chosen.it.room, schedule_type: 'study', note: null });
      }
      // thực hành phòng máy 2 tuần/lần (tuần chẵn của học kỳ, từ tuần 3)
      if (lab) {
        const labWeeks = STUDY_WEEKS.filter((w, i) => i >= 2 && i % 2 === 0 && !(w === HOLIDAY.w));
        let placed = null;
        for (const d of dayOrder) {
          if (placed) break;
          if ((perDay[d] || 0) >= 2) continue;
          for (const [sp, ep] of [[6, 8], [1, 3], [7, 9]]) {
            if (placed) break;
            if (d === 7 && sp <= 5) continue;
            for (const room of LAB_ROOMS) {
              const it = { classes: new Set([cls.name]), teacher, room, sp, ep };
              if (free(labWeeks, d, it)) { placed = { d, it }; break; }
            }
          }
        }
        if (!placed) throw new Error(`Không xếp được thực hành: ${cls.name} ${p.subject_name}`);
        perDay[placed.d] = (perDay[placed.d] || 0) + 1;
        for (const w of labWeeks) {
          take(w, placed.d, placed.it);
          emit({ ...base, w, d: placed.d, sp: placed.it.sp, ep: placed.it.ep, room: placed.it.room, schedule_type: 'practice', note: 'Thực hành nhóm, mang laptop' });
        }
      }
    }
    // sinh hoạt lớp: 4 tuần/lần (lớp KTPM: lịch lặp hằng tuần không ghi ngày)
    const homeroomWeeks = STUDY_WEEKS.filter((w, i) => i % 4 === 0);
    if (cls.homeroomUndated) {
      let ok = false;
      for (const d of dayOrder) {
        if (ok) break;
        for (const sp of [5, 10, 4]) {
          const it = { classes: new Set([cls.name]), teacher: cls.advisor, room: 'C201', sp, ep: sp };
          if (free(STUDY_WEEKS, d, it)) {
            STUDY_WEEKS.forEach((w) => take(w, d, it));
            emit({ faculty_major: m.major_name, class_name: cls.name, cohort: cls.cohort, title: 'Sinh hoạt lớp', subject_code: null, plan: null, credits: null,
              teacher_name: cls.advisor, w: null, d, sp, ep: sp, room: 'C201', schedule_type: 'custom', note: 'Lịch lặp hằng tuần (không ghi ngày)' });
            ok = true; break;
          }
        }
      }
      if (!ok) throw new Error(`Không xếp được sinh hoạt lớp: ${cls.name}`);
    } else {
      const pref = cls.homeroom;
      let slot = null;
      const cands = pref ? [[pref[0], pref[1], pref[3]]] : [];
      for (const d of dayOrder) for (const sp of [5, 10, 4]) for (const room of ['C201', 'C202', 'C203']) cands.push([d, sp, room]);
      for (const [d, sp, room] of cands) {
        const it = { classes: new Set([cls.name]), teacher: cls.advisor, room, sp, ep: sp };
        if (!(d === 7 && sp <= 5) && free(homeroomWeeks, d, it)) { slot = { d, it }; break; }
      }
      if (!slot) throw new Error(`Không xếp được sinh hoạt lớp: ${cls.name}`);
      for (const w of homeroomWeeks) {
        take(w, slot.d, slot.it);
        emit({ faculty_major: m.major_name, class_name: cls.name, cohort: cls.cohort, title: 'Sinh hoạt lớp', subject_code: null, plan: null, credits: null,
          teacher_name: cls.advisor, w, d: slot.d, sp: slot.it.sp, ep: slot.it.ep, room: slot.it.room, schedule_type: 'custom', note: 'Sinh hoạt lớp định kỳ' });
      }
    }
  });

  // ---------- Thi giữa kỳ: sáng Thứ Bảy tuần tới ----------
  CLASSES.forEach((cls, ci) => {
    const m = majorInfo(MAJORS, cls.major);
    const p = planOf(cls.name, cls.midterm);
    const teacher = TEACHER_OF[cls.midterm];
    let ok = false;
    for (const [sp, ep] of [[1, 2], [3, 4]]) {
      if (ok) break;
      for (const room of EXAM_ROOMS) {
        const it = { classes: new Set([cls.name]), teacher, room, sp, ep };
        if (!clash(1, 7, it)) {
          take(1, 7, it);
          emit({ faculty_major: m.major_name, class_name: cls.midtermAsGeneral ? null : cls.name, cohort: cls.midtermAsGeneral || cls.cohort,
            title: cls.midtermAsGeneral ? `Kiểm tra giữa kỳ ${p.subject_name} (lịch chung khóa, ghi khóa "${cls.midtermAsGeneral}")` : `Kiểm tra giữa kỳ ${p.subject_name}`,
            subject_code: p.subject_code, plan: p, credits: p.credits, teacher_name: teacher, w: 1, d: 7, sp, ep, room, schedule_type: 'exam',
            note: 'Thi tự luận 60 phút, mang thẻ sinh viên' });
          ok = true; break;
        }
      }
    }
    if (!ok) throw new Error(`Không xếp được thi giữa kỳ: ${cls.name}`);
  });

  // ---------- Thi cuối kỳ: tuần +7, +8, mỗi lớp tối đa 1 môn/ngày ----------
  const examDays = [7, 8].flatMap((w) => [2, 3, 4, 5, 6, 7].map((d) => ({ w, d })));
  CLASSES.forEach((cls, ci) => {
    const m = majorInfo(MAJORS, cls.major);
    const subjects = plans.filter((p) => p.class_name === cls.name && p.semester_index === curOf[cls.name] && !NO_TIMETABLE.test(p.subject_name));
    let cursor = ci % 3;
    for (const p of subjects) {
      const teacher = TEACHER_OF[p.subject_name] || T.QVINH;
      let ok = false;
      while (!ok && cursor < examDays.length) {
        const { w, d } = examDays[cursor];
        for (const [sp, ep] of [[1, 2], [3, 4], [6, 7]]) {
          if (ok) break;
          for (const room of EXAM_ROOMS) {
            const it = { classes: new Set([cls.name]), teacher, room, sp, ep };
            if (!clash(w, d, it)) {
              take(w, d, it);
              emit({ faculty_major: m.major_name, class_name: cls.name, cohort: cls.cohort, title: `Thi cuối kỳ ${p.subject_name}`, subject_code: p.subject_code, plan: p,
                credits: p.credits, teacher_name: teacher, w, d, sp, ep, room, schedule_type: 'exam', note: 'Thi cuối kỳ' });
              ok = true; break;
            }
          }
        }
        cursor += 1; // ngày thi kế tiếp của lớp cách ít nhất 1 ngày
      }
      if (!ok) throw new Error(`Không xếp được thi cuối kỳ: ${cls.name} ${p.subject_name}`);
    }
  });

  // ---------- Lịch chung theo ngành / khóa (để trống lớp) ----------
  const general = (majorKey, cohortKey, o) => {
    const m = majorInfo(MAJORS, majorKey);
    const it = { classes: new Set(classesOfGeneral(majorKey, cohortKey)), teacher: null, room: o.room, sp: o.sp, ep: o.ep };
    if (clash(o.w, o.d, it)) throw new Error(`Lịch chung bị trùng: ${o.title}`);
    take(o.w, o.d, it);
    emit({ faculty_major: m.major_name, class_name: null, cohort: cohortKey ? `K${cohortKey}` : null, subject_code: null, plan: null, credits: null, teacher_name: null, schedule_type: 'custom', ...o });
  };
  general('HTTT', '23', { title: 'Sinh hoạt công dân - định hướng tốt nghiệp K23', w: 0, d: 7, sp: 6, ep: 10, room: 'Hội trường lớn', note: 'Bắt buộc cho toàn khóa' });
  general('HTTT', null, { title: 'Hội thảo nghề nghiệp ngành HTTT', w: 1, d: 7, sp: 6, ep: 9, room: 'Hội trường lớn', note: 'Khuyến khích tham dự' });

  // ---------- Kiểm tra tự động: không trùng giờ trong cùng ngày ----------
  for (const [k, list] of occ) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (overlap(a, b) && ((a.teacher && a.teacher === b.teacher) || a.room === b.room || [...a.classes].some((c) => b.classes.has(c)))) {
        throw new Error(`Trùng lịch ${k}: ${JSON.stringify([...a.classes])} / ${JSON.stringify([...b.classes])}`);
      }
    }
  }
  return { plans, schedules: rows, curOf, CLASSES, T };
};

module.exports = { buildSchool, CLASSES, T, PROGRAMS };
