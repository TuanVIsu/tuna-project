// Nội dung học liệu mẫu: mỗi môn 4 đoạn; mỗi đoạn 3 câu trắc nghiệm (Dễ / Căn bản / Nâng cao) + 1 thẻ ghi nhớ.
// q: [câu hỏi, [A, B, C, D], đáp án, giải thích]
module.exports = [
  {
    subject: 'Cơ sở dữ liệu', code: 'HTTT204', libId: 1, title: 'Bài giảng Cơ sở dữ liệu - Chương 1-4', semester: 3, year: 1,
    chunks: [
      {
        text: 'Chương 1. Tổng quan về cơ sở dữ liệu. Cơ sở dữ liệu là tập hợp dữ liệu có cấu trúc, liên quan với nhau, được lưu trữ để nhiều người dùng chia sẻ. Hệ quản trị cơ sở dữ liệu (DBMS) là phần mềm giúp định nghĩa, tạo lập, cập nhật và truy vấn dữ liệu. Ưu điểm chính: giảm dư thừa, đảm bảo nhất quán, chia sẻ dữ liệu và kiểm soát truy cập.',
        quiz: [
          ['Hệ quản trị cơ sở dữ liệu (DBMS) là gì?', ['Phần mềm giúp định nghĩa, tạo lập, cập nhật và truy vấn dữ liệu', 'Một tệp Excel chứa dữ liệu', 'Thiết bị phần cứng lưu trữ dữ liệu', 'Ngôn ngữ lập trình hướng đối tượng'], 'A', 'DBMS là phần mềm quản lý toàn bộ vòng đời dữ liệu.'],
          ['Ưu điểm nào sau đây KHÔNG phải của cách tiếp cận cơ sở dữ liệu?', ['Giảm dư thừa dữ liệu', 'Đảm bảo nhất quán dữ liệu', 'Tăng số bản sao dữ liệu ở mỗi phòng ban', 'Kiểm soát truy cập tập trung'], 'C', 'Tăng bản sao là nhược điểm của hệ thống tệp truyền thống.'],
          ['Vì sao lưu dữ liệu tập trung trong DBMS giúp đảm bảo tính nhất quán?', ['Vì dữ liệu được nén nhỏ hơn', 'Vì mỗi dữ liệu chỉ lưu một nơi nên cập nhật một lần là đồng bộ', 'Vì DBMS tự sao lưu mỗi giờ', 'Vì người dùng không thể đọc dữ liệu'], 'B', 'Một bản duy nhất nên không có bản cũ lệch với bản mới.'],
        ],
        card: ['DBMS', 'Database Management System: phần mềm định nghĩa, tạo lập, cập nhật và truy vấn cơ sở dữ liệu.'],
      },
      {
        text: 'Chương 2. Mô hình thực thể - liên kết (ER). Thực thể là đối tượng cần quản lý, thuộc tính mô tả thực thể, khóa là thuộc tính xác định duy nhất một thực thể. Liên kết có bản số 1-1, 1-N hoặc N-N. Liên kết N-N khi chuyển sang mô hình quan hệ phải tách thành một bảng trung gian chứa khóa của hai bên.',
        quiz: [
          ['Trong mô hình ER, thuộc tính xác định duy nhất một thực thể gọi là gì?', ['Thuộc tính đa trị', 'Khóa', 'Thuộc tính dẫn xuất', 'Liên kết'], 'B', 'Khóa giúp phân biệt các thực thể với nhau.'],
          ['Liên kết giữa Sinh viên và Môn học (một SV học nhiều môn, một môn có nhiều SV) có bản số nào?', ['1-1', '1-N', 'N-N', 'Không có liên kết'], 'C', 'Hai chiều đều "nhiều" nên là N-N.'],
          ['Khi chuyển liên kết N-N sang mô hình quan hệ, cách làm đúng là gì?', ['Gộp hai thực thể thành một bảng', 'Thêm khóa ngoại vào một trong hai bảng', 'Tạo bảng trung gian chứa khóa của cả hai bên', 'Bỏ liên kết đi'], 'C', 'Bảng trung gian (ví dụ: dang_ky) giữ cặp khóa của hai thực thể.'],
        ],
        card: ['Bản số liên kết', 'Số thực thể tối đa tham gia mỗi bên của liên kết: 1-1, 1-N, N-N.'],
      },
      {
        text: 'Chương 3. Mô hình quan hệ và ràng buộc toàn vẹn. Quan hệ là một bảng gồm các bộ (dòng) và thuộc tính (cột). Khóa chính không được rỗng và không trùng. Khóa ngoại tham chiếu tới khóa chính của bảng khác, đảm bảo toàn vẹn tham chiếu. Khi xóa dòng cha, có thể chọn CASCADE (xóa theo), SET NULL hoặc RESTRICT (chặn xóa).',
        quiz: [
          ['Khóa chính của một bảng phải thỏa điều kiện nào?', ['Được phép rỗng', 'Không rỗng và không trùng', 'Luôn là kiểu chuỗi', 'Phải có ít nhất hai cột'], 'B', 'Khóa chính bắt buộc NOT NULL và UNIQUE.'],
          ['Khóa ngoại dùng để đảm bảo loại ràng buộc nào?', ['Toàn vẹn miền giá trị', 'Toàn vẹn tham chiếu', 'Ràng buộc định dạng ngày', 'Ràng buộc mật khẩu'], 'B', 'Khóa ngoại phải trỏ tới một dòng có thật ở bảng cha.'],
          ['Muốn giữ lại dòng con nhưng bỏ liên kết khi xóa dòng cha, nên dùng tùy chọn nào?', ['ON DELETE CASCADE', 'ON DELETE RESTRICT', 'ON DELETE SET NULL', 'ON UPDATE CASCADE'], 'C', 'SET NULL giữ dòng con, đặt cột khóa ngoại về NULL.'],
        ],
        card: ['ON DELETE CASCADE', 'Khi xóa dòng cha thì các dòng con tham chiếu tới nó cũng bị xóa theo.'],
      },
      {
        text: 'Chương 4. Ngôn ngữ SQL. Câu lệnh SELECT dùng để truy vấn, WHERE lọc dòng, GROUP BY gom nhóm, HAVING lọc nhóm sau khi gom, ORDER BY sắp xếp. JOIN nối các bảng theo điều kiện; LEFT JOIN giữ mọi dòng bảng bên trái kể cả khi không khớp. Chỉ mục (INDEX) giúp tăng tốc truy vấn nhưng làm chậm thao tác ghi.',
        quiz: [
          ['Mệnh đề nào dùng để sắp xếp kết quả truy vấn?', ['GROUP BY', 'ORDER BY', 'WHERE', 'HAVING'], 'B', 'ORDER BY sắp xếp tăng hoặc giảm dần.'],
          ['Điểm khác nhau giữa WHERE và HAVING là gì?', ['WHERE lọc nhóm, HAVING lọc dòng', 'WHERE lọc dòng trước khi gom nhóm, HAVING lọc nhóm sau khi gom', 'Hai mệnh đề giống hệt nhau', 'HAVING chỉ dùng với JOIN'], 'B', 'HAVING làm việc trên kết quả GROUP BY.'],
          ['Vì sao không nên tạo chỉ mục cho mọi cột?', ['Vì chỉ mục làm sai kết quả truy vấn', 'Vì chỉ mục tốn chỗ và làm chậm INSERT/UPDATE/DELETE', 'Vì PostgreSQL không hỗ trợ nhiều chỉ mục', 'Vì chỉ mục xóa dữ liệu cũ'], 'B', 'Mỗi lần ghi phải cập nhật thêm mọi chỉ mục liên quan.'],
        ],
        card: ['LEFT JOIN', 'Giữ mọi dòng của bảng bên trái; cột của bảng bên phải là NULL nếu không khớp.'],
      },
    ],
  },
  {
    subject: 'Lập trình Web', code: 'CNTT301', libId: 2, title: 'Giáo trình Lập trình Web căn bản', semester: 1, year: 2,
    chunks: [
      {
        text: 'Bài 1. HTML là ngôn ngữ đánh dấu mô tả cấu trúc trang web bằng các thẻ như h1, p, a, img. Thẻ a tạo liên kết qua thuộc tính href; thẻ img cần thuộc tính alt để mô tả ảnh cho trình đọc màn hình. HTML ngữ nghĩa (header, nav, main, footer) giúp trang dễ tiếp cận và tốt cho công cụ tìm kiếm.',
        quiz: [
          ['Thẻ HTML nào dùng để tạo liên kết?', ['<img>', '<a>', '<p>', '<div>'], 'B', 'Thẻ a cùng thuộc tính href tạo siêu liên kết.'],
          ['Thuộc tính alt của thẻ img có tác dụng gì?', ['Đổi kích thước ảnh', 'Mô tả ảnh cho trình đọc màn hình và khi ảnh lỗi', 'Tạo hiệu ứng động', 'Nén ảnh'], 'B', 'alt phục vụ khả năng tiếp cận.'],
          ['Lợi ích chính của việc dùng thẻ ngữ nghĩa như <main>, <nav> là gì?', ['Trang tải nhanh gấp đôi', 'Trình duyệt tự thêm CSS đẹp', 'Trình đọc màn hình và công cụ tìm kiếm hiểu đúng cấu trúc trang', 'Không cần viết CSS nữa'], 'C', 'Ngữ nghĩa giúp máy hiểu vai trò từng vùng.'],
        ],
        card: ['HTML ngữ nghĩa', 'Dùng thẻ mô tả đúng vai trò (header, nav, main, footer) thay vì chỉ dùng div.'],
      },
      {
        text: 'Bài 2. CSS định dạng giao diện. Bộ chọn lớp viết bằng dấu chấm, bộ chọn id viết bằng dấu thăng. Độ ưu tiên: id cao hơn lớp, lớp cao hơn thẻ. Flexbox sắp xếp phần tử theo một chiều; Grid sắp xếp theo hai chiều. Media query giúp giao diện thay đổi theo bề rộng màn hình (responsive).',
        quiz: [
          ['Bộ chọn lớp trong CSS được viết như thế nào?', ['#ten', '.ten', '@ten', '*ten'], 'B', 'Dấu chấm cho lớp, dấu thăng cho id.'],
          ['Bộ chọn nào có độ ưu tiên cao nhất trong các lựa chọn sau?', ['p', '.note', '#main', 'div p'], 'C', 'id có độ ưu tiên cao hơn lớp và thẻ.'],
          ['Muốn bố cục đổi từ 3 cột sang 1 cột trên điện thoại, nên dùng gì?', ['Thẻ <table>', 'Media query kết hợp Grid hoặc Flexbox', 'Thuộc tính alt', 'JavaScript alert'], 'B', 'Media query áp dụng CSS khác theo bề rộng màn hình.'],
        ],
        card: ['Media query', 'Quy tắc CSS chỉ áp dụng khi màn hình thỏa điều kiện, ví dụ max-width: 600px.'],
      },
      {
        text: 'Bài 3. JavaScript làm trang web có tương tác. Biến khai báo bằng let hoặc const; const không cho gán lại. Sự kiện click được bắt bằng addEventListener. Hàm async kết hợp await giúp viết mã bất đồng bộ dễ đọc, ví dụ gọi API bằng fetch rồi chờ kết quả.',
        quiz: [
          ['Từ khóa nào khai báo biến không thể gán lại giá trị?', ['var', 'let', 'const', 'static'], 'C', 'const không cho gán lại tham chiếu.'],
          ['Phương thức nào dùng để gắn hàm xử lý sự kiện click?', ['addEventListener', 'getElementById', 'querySelectorAll', 'appendChild'], 'A', 'addEventListener("click", handler).'],
          ['Từ khóa await chỉ dùng được ở đâu (ngoài module cấp cao nhất)?', ['Trong hàm khai báo async', 'Trong mọi vòng lặp for', 'Trong thẻ <style>', 'Trong câu lệnh switch'], 'A', 'await phải nằm trong hàm async.'],
        ],
        card: ['async/await', 'Cú pháp viết mã bất đồng bộ như tuần tự; await chờ Promise hoàn tất.'],
      },
      {
        text: 'Bài 4. Giao tiếp với máy chủ qua HTTP. Phương thức GET lấy dữ liệu, POST tạo mới, PUT cập nhật, DELETE xóa. Mã trạng thái 200 là thành công, 401 là chưa đăng nhập, 403 là không có quyền, 404 là không tìm thấy, 500 là lỗi máy chủ. API REST thường trả dữ liệu dạng JSON.',
        quiz: [
          ['Phương thức HTTP nào thường dùng để tạo mới dữ liệu?', ['GET', 'POST', 'DELETE', 'HEAD'], 'B', 'POST gửi dữ liệu để tạo mới.'],
          ['Mã trạng thái 403 nghĩa là gì?', ['Không tìm thấy', 'Lỗi máy chủ', 'Đã đăng nhập nhưng không có quyền', 'Thành công'], 'C', '401 là chưa đăng nhập, 403 là không đủ quyền.'],
          ['Người dùng đã đăng nhập gọi API xóa bài của người khác, máy chủ nên trả mã nào?', ['200', '201', '403', '304'], 'C', 'Đã xác thực nhưng không có quyền thao tác trên tài nguyên đó.'],
        ],
        card: ['HTTP 401 và 403', '401: chưa xác thực (chưa đăng nhập). 403: đã xác thực nhưng không có quyền.'],
      },
    ],
  },
  {
    subject: 'Mạng máy tính', code: 'CNTT205', libId: 3, title: 'Slide Mạng máy tính - Mô hình TCP/IP', semester: 2, year: 2,
    chunks: [
      {
        text: 'Phần 1. Mô hình OSI gồm 7 tầng: Vật lý, Liên kết dữ liệu, Mạng, Giao vận, Phiên, Trình diễn, Ứng dụng. Mô hình TCP/IP gọn hơn với 4 tầng: Truy cập mạng, Internet, Giao vận, Ứng dụng. Mỗi tầng chỉ giao tiếp với tầng ngay trên và ngay dưới nó.',
        quiz: [
          ['Mô hình OSI có bao nhiêu tầng?', ['4', '5', '7', '9'], 'C', 'OSI có 7 tầng.'],
          ['Tầng nào trong mô hình TCP/IP tương ứng với tầng Mạng của OSI?', ['Ứng dụng', 'Giao vận', 'Internet', 'Truy cập mạng'], 'C', 'Tầng Internet chứa giao thức IP.'],
          ['Vì sao chia mạng thành nhiều tầng?', ['Để tăng tốc độ đường truyền vật lý', 'Để mỗi tầng làm một việc, dễ thay đổi một tầng mà không ảnh hưởng tầng khác', 'Để không cần địa chỉ IP', 'Để mã hóa toàn bộ dữ liệu'], 'B', 'Phân tầng giúp tách biệt trách nhiệm.'],
        ],
        card: ['Mô hình TCP/IP', '4 tầng: Truy cập mạng, Internet, Giao vận, Ứng dụng.'],
      },
      {
        text: 'Phần 2. Địa chỉ IPv4 dài 32 bit, viết thành 4 số thập phân cách nhau bằng dấu chấm. Mặt nạ mạng con xác định phần mạng và phần máy. Ví dụ 192.168.1.0/24 có 256 địa chỉ, trong đó 254 địa chỉ gán được cho máy vì trừ địa chỉ mạng và địa chỉ quảng bá.',
        quiz: [
          ['Địa chỉ IPv4 dài bao nhiêu bit?', ['16', '32', '64', '128'], 'B', 'IPv4 dài 32 bit, IPv6 dài 128 bit.'],
          ['Mặt nạ mạng con dùng để làm gì?', ['Mã hóa gói tin', 'Xác định phần mạng và phần máy của địa chỉ IP', 'Tăng băng thông', 'Đặt tên miền'], 'B', 'Subnet mask tách network và host.'],
          ['Mạng 192.168.1.0/24 có bao nhiêu địa chỉ gán được cho máy?', ['256', '255', '254', '128'], 'C', '256 trừ địa chỉ mạng và địa chỉ quảng bá còn 254.'],
        ],
        card: ['Địa chỉ quảng bá', 'Địa chỉ cuối của mạng con, gửi tới mọi máy trong mạng; không gán cho máy.'],
      },
      {
        text: 'Phần 3. Tầng giao vận có hai giao thức chính. TCP hướng kết nối, bắt tay ba bước, đảm bảo dữ liệu đến đủ và đúng thứ tự, phù hợp web và email. UDP không kết nối, không đảm bảo tin cậy nhưng nhanh, phù hợp gọi video và trò chơi trực tuyến.',
        quiz: [
          ['Giao thức nào hướng kết nối và đảm bảo tin cậy?', ['UDP', 'TCP', 'IP', 'ARP'], 'B', 'TCP có bắt tay ba bước và xác nhận.'],
          ['TCP thiết lập kết nối bằng cơ chế nào?', ['Bắt tay hai bước', 'Bắt tay ba bước', 'Gửi quảng bá', 'Không cần thiết lập'], 'B', 'SYN, SYN-ACK, ACK.'],
          ['Ứng dụng gọi video trực tuyến thường chọn UDP vì sao?', ['Vì UDP mã hóa tốt hơn', 'Vì độ trễ thấp quan trọng hơn việc nhận đủ mọi gói', 'Vì UDP bắt buộc với video', 'Vì TCP không gửi được hình ảnh'], 'B', 'Mất vài gói chấp nhận được, trễ thì không.'],
        ],
        card: ['TCP và UDP', 'TCP: tin cậy, có thứ tự, chậm hơn. UDP: không kết nối, nhanh, có thể mất gói.'],
      },
      {
        text: 'Phần 4. Tầng ứng dụng. DNS phân giải tên miền thành địa chỉ IP. HTTP dùng cổng 80, HTTPS dùng cổng 443 và mã hóa bằng TLS. DHCP cấp địa chỉ IP tự động cho máy khi vào mạng.',
        quiz: [
          ['Dịch vụ nào chuyển tên miền thành địa chỉ IP?', ['DHCP', 'DNS', 'FTP', 'SMTP'], 'B', 'DNS là hệ thống phân giải tên miền.'],
          ['HTTPS mặc định dùng cổng nào?', ['21', '80', '443', '8080'], 'C', 'HTTP 80, HTTPS 443.'],
          ['Máy tính vào mạng Wi-Fi mới và tự có địa chỉ IP là nhờ giao thức nào?', ['DNS', 'DHCP', 'TLS', 'ICMP'], 'B', 'DHCP cấp phát IP tự động.'],
        ],
        card: ['DHCP', 'Giao thức cấp địa chỉ IP, mặt nạ mạng, cổng mặc định cho máy khi vào mạng.'],
      },
    ],
  },
];
