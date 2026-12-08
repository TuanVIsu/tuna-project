// src/services/extractText.js
// [DOC-TXT1] Lấy CHỮ THẬT từ tệp người dùng tải lên để gửi cho AI.
// Trước đây .docx/.pdf bị đọc bằng FileReader.readAsText (docx là file ZIP -> ra ký tự rác) hoặc chỉ lưu
// "Tài liệu: tên file", nên AI tạo câu hỏi về "chuỗi ký tự vỡ mã". Dùng đúng 2 thư viện trình xem đang dùng
// (mammoth cho Word, pdf.js cho PDF), nạp từ cdnjs khi cần và dùng chung biến toàn cục với DocsSection.

const MAMMOTH_SRC = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.4.21/mammoth.browser.min.js";
const MAMMOTH_SRI = "sha512-bGuEL2NBSooMeQLM6bf6Xdywje4PWKegNTuKpghz2xgFXtRjEs4B3X1ql7nghiCvt8gXBAks5S3KN3Jp3Jgtow==";
const PDFJS_SRC = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// Định dạng trình duyệt không lấy được chữ -> nhắc lưu lại thành .docx/PDF
const UNSUPPORTED = [".doc", ".pptx", ".xlsx", ".ppt", ".xls"];

export class ExtractError extends Error {}

const loadScript = (src, globalName, integrity) =>
  new Promise((resolve, reject) => {
    if (window[globalName]) return resolve(window[globalName]);
    const s = document.createElement("script");
    s.src = src;
    if (integrity) {
      s.integrity = integrity;
      s.crossOrigin = "anonymous";
    }
    s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error("load")));
    s.onerror = () => reject(new Error("load"));
    document.head.appendChild(s);
  });

// Gom khoảng trắng thừa, bỏ ký tự điều khiển; giữ xuống dòng giữa các đoạn
export const cleanExtracted = (text) =>
  String(text || "")
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F�]/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const readDocx = async (file) => {
  let mammoth;
  try {
    mammoth = await loadScript(MAMMOTH_SRC, "mammoth", MAMMOTH_SRI);
  } catch {
    throw new ExtractError("Chưa tải được bộ đọc Word. Kiểm tra mạng rồi thử lại.");
  }
  try {
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value;
  } catch {
    throw new ExtractError("Tệp Word bị lỗi hoặc không đúng định dạng .docx.");
  }
};

const readPdf = async (file) => {
  let lib;
  try {
    lib = await loadScript(PDFJS_SRC, "pdfjsLib");
  } catch {
    throw new ExtractError("Chưa tải được bộ đọc PDF. Kiểm tra mạng rồi thử lại.");
  }
  lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  try {
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      // hasEOL: pdf.js báo hết dòng -> xuống dòng, còn lại nối bằng dấu cách
      pages.push(tc.items.map((it) => (it.str || "") + (it.hasEOL ? "\n" : " ")).join(""));
    }
    return pages.join("\n\n");
  } catch (e) {
    if (e?.name === "PasswordException") throw new ExtractError("PDF có mật khẩu. Hãy bỏ mật khẩu rồi tải lại.");
    throw new ExtractError("Tệp PDF bị lỗi, không đọc được.");
  }
};

/**
 * Trả về chữ đã làm sạch của tệp. Ném ExtractError (câu tiếng Việt cho người dùng) khi không đọc được.
 */
export const extractTextFromFile = async (file) => {
  const name = String(file?.name || "").toLowerCase();
  if (UNSUPPORTED.some((ext) => name.endsWith(ext))) {
    throw new ExtractError("Chưa đọc được chữ trong tệp này. Hãy lưu thành .docx hoặc PDF rồi tải lại.");
  }
  let raw;
  if (name.endsWith(".docx")) raw = await readDocx(file);
  else if (name.endsWith(".pdf")) raw = await readPdf(file);
  else if (name.endsWith(".txt")) raw = await file.text();
  else throw new ExtractError("Chỉ hỗ trợ tệp PDF, DOCX hoặc TXT.");

  const text = cleanExtracted(raw);
  if (text.replace(/\s/g, "").length < 20) {
    throw new ExtractError("Không đọc được chữ trong tệp này (có thể là bản scan/ảnh). Hãy dùng tệp có chữ chọn được.");
  }
  return text;
};

/**
 * Nội dung tài liệu cũ không dùng được cho AI: rỗng, chỉ có "Tài liệu: tên file" (tải ở tab Tài liệu bản cũ),
 * ký tự rác do đọc .docx như file chữ (có "PK", nhiều ký tự hỏng), hoặc mã PDF thô.
 */
export const isUnreadableContent = (content) => {
  const s = String(content || "");
  const body = s.trim();
  if (body.replace(/\s/g, "").length < 20) return true;
  if (/^Tài liệu: [^\n]{1,260}$/.test(body)) return true;
  if (/^PK[\u0003\u0005\u0007]/.test(body) || /\[Content_Types\]\.xml|word\/document\.xml/.test(s)) return true;
  // eslint-disable-next-line no-control-regex
  const bad = (s.match(/[\u0000-\u0008\u000E-\u001F�]/g) || []).length;
  if (bad / s.length > 0.02) return true;
  const pdfTokens = (s.match(/\b(endobj|endstream|FlateDecode|xref)\b/g) || []).length;
  return pdfTokens >= 3;
};
