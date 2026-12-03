// utils/extractText.js
// [Q2] Trích chữ từ file học liệu admin (PDF, DOCX, TXT) ở server để tạo ngân hàng câu hỏi theo đoạn.
// Chữ được lưu vào CSDL theo đoạn (chunk_texts, thứ tự ở doc_chunks) nên câu hỏi vẫn còn dù file trên ổ đĩa Render bị xóa.
const fs = require('fs');
const path = require('path');

const MAX_TEXT = 400000;

// pdf-parse 1.x: nạp thẳng lib/ (index.js của gói tự chạy đoạn thử nghiệm khi không có module.parent)
const pdfParse = (buf) => require('pdf-parse/lib/pdf-parse.js')(buf);
const mammoth = () => require('mammoth');

/** Trả về chuỗi chữ hoặc '' nếu định dạng không hỗ trợ / không đọc được (ảnh, slide, file hỏng). */
const extractText = async (filePath, originalName = '') => {
  const ext = path.extname(originalName || filePath).toLowerCase();
  try {
    if (ext === '.pdf') {
      const data = await pdfParse(await fs.promises.readFile(filePath));
      return String(data.text || '').slice(0, MAX_TEXT);
    }
    if (ext === '.docx') {
      const r = await mammoth().extractRawText({ path: filePath });
      return String(r.value || '').slice(0, MAX_TEXT);
    }
    if (ext === '.txt') {
      return (await fs.promises.readFile(filePath, 'utf8')).slice(0, MAX_TEXT);
    }
  } catch (e) {
    console.warn(`[extractText] Không đọc được chữ từ ${originalName || filePath}:`, e.message);
  }
  return '';
};

module.exports = { extractText };
