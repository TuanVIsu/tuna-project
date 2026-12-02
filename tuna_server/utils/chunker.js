// utils/chunker.js
// [Q1] Chuẩn hóa văn bản -> chia ĐOẠN ổn định -> băm từng đoạn.
//
// Mục tiêu: hai bản tài liệu chỉ khác hình thức (dấu tiếng Việt dựng sẵn/tổ hợp, khoảng trắng, số trang, đầu/chân
// trang) cho ra CÙNG hash; thêm/bớt một chương chỉ làm đổi hash của các đoạn quanh chỗ sửa, không làm xô lệch
// toàn bộ các đoạn phía sau.
const crypto = require('crypto');

const TARGET = 2000; // độ dài mong muốn của 1 đoạn (ký tự)
const MIN = 600; // ngắn hơn thì không cắt
const MAX = 2600; // dài hơn thì bắt buộc cắt
const MAX_CHUNKS = 400; // chặn tài liệu quá lớn

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// Dòng chỉ là số trang: "12", "Trang 12", "12/80", "- 12 -"
const PAGE_NUMBER = /^[\s\-–—]*(trang|page)?\s*\d{1,4}(\s*\/\s*\d{1,4})?[\s\-–—]*$/i;
// Dòng mở đầu một mục mới (dùng làm ranh giới đoạn tự nhiên)
const HEADING = /^(chương|chuong|bài|bai|phần|phan|mục|muc|chapter|section|lesson|part)\b|^(\d{1,2}(\.\d{1,2}){0,3}|[IVXLC]{1,6})[.)]?\s+\S/i;

const normalizeText = (raw) => {
  let s = String(raw || '').normalize('NFC');
  s = s.replace(/\r\n?/g, '\n').replace(/[   \t]/g, ' ');
  s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f​-‍﻿]/g, '');
  s = s.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"');
  s = s.replace(/[‐-―−]/g, '-');

  let lines = s.split('\n').map((l) => l.replace(/ {2,}/g, ' ').trim());
  lines = lines.filter((l) => !PAGE_NUMBER.test(l) || l === '');

  // Đầu/chân trang lặp lại: dòng ngắn xuất hiện >= 3 lần (không tính dòng kết thúc bằng ":" như "Ví dụ:")
  const counts = new Map();
  for (const l of lines) if (l && l.length <= 80) counts.set(l, (counts.get(l) || 0) + 1);
  lines = lines.filter((l) => !(l && l.length <= 80 && counts.get(l) >= 3 && !/:$/.test(l)));

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

// Dạng rút gọn để băm: không phân biệt hoa/thường, khoảng trắng, xuống dòng
const canonical = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();
const hashChunk = (text) => sha256(canonical(text));

// Đoạn văn quá dài (PDF thường không có dòng trống) -> tách theo dòng rồi theo câu
const splitLong = (para) => {
  if (para.length <= MAX) return [para];
  const parts = [];
  let buf = '';
  const units = para.includes('\n') ? para.split('\n') : para.split(/(?<=[.!?;:])\s+/);
  for (const u of units) {
    if (u.length > MAX) {
      if (buf) parts.push(buf), (buf = '');
      for (let i = 0; i < u.length; i += MAX) parts.push(u.slice(i, i + MAX));
      continue;
    }
    if (buf && buf.length + u.length + 1 > MAX) parts.push(buf), (buf = '');
    buf = buf ? `${buf}${para.includes('\n') ? '\n' : ' '}${u}` : u;
  }
  if (buf) parts.push(buf);
  return parts;
};

/**
 * Chia đoạn theo NỘI DUNG (content-defined): quyết định cắt chỉ dựa vào đoạn đang gom, không dựa vào vị trí tuyệt đối.
 * Cắt khi: (a) đoạn kế tiếp là tiêu đề mục và đã đủ MIN; (b) đã đủ TARGET và đoạn văn vừa gom có hash rơi vào
 * 1/3 trường hợp; (c) vượt MAX. Nhờ vậy chèn thêm một chương thì các ranh giới phía sau tự khớp lại.
 */
const chunkText = (normalized) => {
  const paras = normalized
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap(splitLong);

  const chunks = [];
  let buf = [];
  let len = 0;
  const flush = () => {
    if (buf.length) chunks.push(buf.join('\n\n'));
    buf = [];
    len = 0;
  };

  for (let i = 0; i < paras.length; i++) {
    const p = paras[i];
    if (len > 0 && len + p.length > MAX) flush();
    if (len >= MIN && HEADING.test(p)) flush();
    buf.push(p);
    len += p.length + 2;
    if (len >= TARGET && parseInt(sha256(canonical(p)).slice(0, 8), 16) % 3 === 0) flush();
  }
  flush();

  // Đoạn cuối quá ngắn thì gộp vào đoạn trước (tránh đoạn chỉ có vài chữ)
  if (chunks.length > 1 && chunks[chunks.length - 1].length < MIN / 3) {
    const last = chunks.pop();
    chunks[chunks.length - 1] += `\n\n${last}`;
  }
  return chunks.slice(0, MAX_CHUNKS);
};

/** Văn bản thô -> { docHash, chunks: [{ position, hash, text, chars }] } */
const analyzeDocument = (raw) => {
  const normalized = normalizeText(raw);
  const chunks = chunkText(normalized).map((text, position) => ({
    position,
    hash: hashChunk(text),
    text,
    chars: text.length,
  }));
  return { docHash: sha256(canonical(normalized)), normalized, chunks };
};

module.exports = { normalizeText, chunkText, hashChunk, analyzeDocument, canonical, sha256 };
