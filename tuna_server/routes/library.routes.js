// routes/library.routes.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { publicError, errorStatus } = require('../utils/publicError'); // [P8] không trả câu lỗi kỹ thuật về client
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const xlsx = require('xlsx');
const { requireAdmin, isAdminToken } = require('../middlewares/auth');
const { getAuthUserId } = require('../middlewares/auth');
const { extractText } = require('../utils/extractText');
const { syncDocument, removeDocument, pregenerateForLibrary } = require('../utils/questionBank');
const { saveExamQuestions, deleteExam, ExamQuestionConflict } = require('../utils/examQuestions'); // [EX2]
const { readMajors, readCodes, findSubjectScopes, isStudying } = require('../utils/subjectScope'); // [ST1]
const { currentSubjects } = require('../rules/facts');

// [Q2] Tách chữ của file học liệu -> danh sách đoạn (doc_key "lib:<id>").
// [QB2] Mặc định KHÔNG sinh sẵn câu: câu chỉ được sinh khi có SV làm bài tới đoạn đó (pickQuestions) -> chỉ tốn token
// cho phần thật sự được học. Admin chọn "Sinh sẵn câu hỏi" (pregenerate) thì sinh nền cho đoạn MỚI như trước.
// File không đọc được chữ (ảnh, slide, video) thì bỏ liên kết đoạn cũ: câu của nội dung cũ không còn phát cho học liệu này.
const MIN_TEXT = 200;
const wantsPregenerate = (v) => v === true || v === 'true' || v === '1' || v === 'on';
const indexLibraryFile = async ({ libraryId, file, subject, title, published, adminUserId, pregenerate = false }) => {
  const docKey = `lib:${libraryId}`;
  const text = file ? await extractText(file.path, file.originalname) : '';
  if (text.replace(/\s+/g, '').length < MIN_TEXT) {
    await removeDocument(docKey).catch(() => {});
    return { indexed: false };
  }
  // [DB2] Chữ của học liệu chỉ lưu theo đoạn (chunk_texts, thứ tự ở doc_chunks); không giữ thêm bản toàn văn.
  const diff = await syncDocument({
    docKey,
    visibility: published ? 'public' : 'draft',
    storeText: true,
    title,
    subject,
    text,
  });
  if (pregenerate && diff.added.length) {
    setImmediate(() => {
      pregenerateForLibrary({ libraryId, subject, adminUserId, hashes: diff.added }).catch((e) =>
        console.warn(`[Q2] Sinh sẵn câu cho học liệu ${libraryId} lỗi:`, e.message)
      );
    });
  }
  return {
    indexed: true,
    chunks: diff.chunks.length,
    kept: diff.kept,
    added: diff.added.length,
    removed: diff.removed.length,
    carried: diff.carried,
    pregenerate: Boolean(pregenerate && diff.added.length),
  };
};


const uploadDir = path.join(__dirname, '../uploads/library');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Cấu hình lưu trữ cho tài liệu (PDF, Word, Slide...)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  },
});
// [Bảo mật] Chỉ cho phép định dạng tài liệu học tập; chặn .html/.svg/.js... (tránh XSS lưu trữ qua /uploads)
const ALLOWED_DOC_EXT = /\.(pdf|doc|docx|ppt|pptx|xls|xlsx|txt|rtf|zip|rar|png|jpe?g|mp4)$/i;
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024, files: 30 },
  fileFilter: (req, file, cb) => {
    const ok = ALLOWED_DOC_EXT.test(file.originalname || '');
    cb(ok ? null : new Error(`Định dạng file không được hỗ trợ: ${path.extname(file.originalname || '')}`), ok);
  },
});
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(xlsx|xls|csv)$/i.test(file.originalname || '');
    cb(ok ? null : new Error('Chỉ chấp nhận file Excel (.xlsx, .xls, .csv)!'), ok);
  },
});

// =============================================================================
// 1. LẤY DANH SÁCH HỌC LIỆU & ĐỀ THI (KÈM BỘ LỌC ĐỒNG BỘ)
// =============================================================================
router.get('/', async (req, res) => {
  try {
    const { major, year, semester, isReference, subCategory, isPublished, search } = req.query;

    const baseUnionQuery = `
      SELECT 
        id::text AS id,
        faculty_majors AS "facultyMajors",
        academic_year AS "year",
        semester,
        subject_name AS "subject",
        is_reference AS "isReference",
        sub_category AS "subCategory",
        is_published AS "isPublished",
        curriculum_subject_code AS "curriculumSubjectCode",
        related_codes AS "relatedCodes",
        resource_type AS "resourceType",
        NULL::text AS "examType",
        title,
        file_type AS "type",
        file_size AS "size",
        download_url AS "downloadUrl",
        embed_url AS "embedUrl",
        duration,
        author,
        created_at,
        TO_CHAR(created_at, 'DD/MM/YYYY') AS "createdAt"
      FROM admin_library_resources

      UNION ALL

      SELECT 
        ('exam_' || id)::text AS id,
        CASE WHEN CARDINALITY(faculty_majors) > 0 THEN faculty_majors ELSE ARRAY[faculty_major::text] END AS "facultyMajors",
        academic_year AS "year",
        semester,
        subject_name AS "subject",
        false AS "isReference",
        'exam_prep' AS "subCategory",
        is_published AS "isPublished",
        subject_code AS "curriculumSubjectCode",
        related_codes AS "relatedCodes",
        'quiz' AS "resourceType",
        exam_type AS "examType",
        title,
        'QUIZ' AS "type",
        (total_questions || ' câu') AS "size",
        ('#exam/' || id) AS "downloadUrl",
        null AS "embedUrl",
        (duration_minutes || ' phút') AS duration,
        'Hệ Thống Đề Thi' AS author,
        created_at,
        TO_CHAR(created_at, 'DD/MM/YYYY') AS "createdAt"
      FROM exam_tests
    `;

    let query = `SELECT * FROM (${baseUnionQuery}) AS combined_library WHERE 1=1`;
    const params = [];

    if (major && major !== 'Tất cả' && major !== 'all') {
      params.push(major.trim());
      query += ` AND $${params.length} = ANY("facultyMajors")`;
    }
    if (year && year !== 'all') {
      params.push(Number(year));
      query += ` AND "year" = $${params.length}`;
    }
    if (semester && semester !== 'all') {
      params.push(Number(semester));
      query += ` AND semester = $${params.length}`;
    }
    if (isReference && isReference !== 'all') {
      params.push(isReference === 'true');
      query += ` AND "isReference" = $${params.length}`;
    }
    if (subCategory && subCategory !== 'all') {
      params.push(subCategory);
      query += ` AND "subCategory" = $${params.length}`;
    }
    if (!isAdminToken(req)) {
      // [Bảo mật] Người dùng thường chỉ thấy học liệu đã xuất bản
      query += ` AND "isPublished" = TRUE`;
    } else if (isPublished && isPublished !== 'all') {
      params.push(isPublished === 'true');
      query += ` AND "isPublished" = $${params.length}`;
    }
    if (search && search.trim()) {
      params.push(`%${search.trim().toLowerCase()}%`);
      query += ` AND (
        LOWER(title) ILIKE $${params.length} 
        OR LOWER("subject") ILIKE $${params.length} 
        OR LOWER(COALESCE("curriculumSubjectCode", '')) ILIKE $${params.length}
        OR LOWER(author) ILIKE $${params.length}
      )`;
    }

    query += ` ORDER BY created_at DESC`;

    const { rows } = await pool.query(query, params);
    // [ST1] SV đăng nhập: đánh dấu học liệu của môn đang học (lịch lớp, buổi học chung, môn học ghép). Lỗi thì bỏ qua, vẫn trả danh sách.
    const userId = isAdminToken(req) ? null : getAuthUserId(req);
    const mine = userId ? await currentSubjects(userId).catch((e) => { console.warn('[ST1] Không lấy được môn đang học:', e.message); return null; }) : null;
    if (mine) rows.forEach((r) => { r.isStudying = isStudying(r, mine); });
    res.json({ success: true, all: rows, total: rows.length });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// =============================================================================
// 2. LẤY DANH MỤC MÔN HỌC ĐỒNG BỘ TỪ KHUNG CTĐT
// =============================================================================
router.get('/curriculum-sync-subjects', async (req, res) => {
  try {
    const query = `
      SELECT DISTINCT ON (cp.subject_code, cp.major_name)
        cp.subject_code AS "subjectCode",
        cp.subject_name AS "subjectName",
        cp.credits,
        cp.semester_index AS "semesterIndex",
        cp.academic_year AS "academicYear",
        cp.major_name AS "majorName",
        COALESCE(fm.semesters_per_year, 3) AS "semestersPerYear"
      FROM curriculum_plans cp
      LEFT JOIN faculty_majors fm ON cp.major_name = fm.major_name
      ORDER BY cp.subject_code, cp.major_name, cp.id ASC
    `;
    const { rows } = await pool.query(query);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// [ST1] Môn này có ở những ngành/lớp nào -> ô "Áp dụng cho" của form Đăng học liệu và Tạo đề
router.get('/subject-scopes', requireAdmin, async (req, res) => {
  try {
    const name = String(req.query.name || '').trim().slice(0, 255);
    const code = String(req.query.code || '').trim().slice(0, 50);
    if (!name && !code) return res.json({ success: true, data: [] });
    res.json({ success: true, data: await findSubjectScopes({ name, code }) });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// =============================================================================
// 3. ĐỔI NHANH TRẠNG THÁI HIỂN THỊ (ẨN / HIỆN)
// =============================================================================
router.patch('/:id/toggle-status', requireAdmin, async (req, res) => {
  try {
    const rawId = String(req.params.id);
    const isExam = rawId.startsWith('exam_');
    const realId = isExam ? Number(rawId.replace('exam_', '')) : Number(rawId);

    const table = isExam ? 'exam_tests' : 'admin_library_resources';
    const result = await pool.query(
      `UPDATE ${table} 
       SET is_published = NOT is_published 
       WHERE id = $1 RETURNING id, is_published AS "isPublished"`,
      [realId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy mục này' });
    }
    res.json({ success: true, isPublished: result.rows[0].isPublished });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// =============================================================================
// 4. ĐĂNG TẢI HỌC LIỆU HÀNG LOẠT (PDF, DOC, VIDEO, PPTX)
// =============================================================================
router.post('/batch', requireAdmin, pool.keepScope(upload.array('files')), async (req, res) => {
  let client = null;
  try {
    const {
      facultyMajors,
      year,
      semester,
      subject,
      subjectCode,
      isReference,
      subCategory,
      isPublished,
      author,
      items,
    } = req.body;

    if (!subject || !subject.trim()) {
      return res.status(400).json({ success: false, error: 'Tên môn học không được để trống!' });
    }

    const parsedMajors = readMajors(facultyMajors);
    const relatedCodes = readCodes(req.body.relatedCodes, subjectCode) || [];
    const parsedItems = typeof items === 'string' ? JSON.parse(items) : items;
    const uploadedFiles = req.files || [];

    if (!Array.isArray(parsedItems) || parsedItems.length === 0) {
      return res.status(400).json({ success: false, error: 'Không có học liệu nào để lưu!' });
    }

    let fileIndex = 0;
    const insertedIds = [];
    const toIndex = [];

    // Bọc trong transaction: lỗi giữa chừng không để lại dữ liệu nửa vời
    client = await pool.connect();
    await client.query('BEGIN');

    for (const item of parsedItems) {
      let downloadUrl = '#';
      let fileType = item.fileType || 'DOC';
      let fileSize = item.fileSize || '1.0 MB';
      let embedUrl = item.embedUrl || null;
      let duration = item.duration || null;

      let itemFile = null;
      if (item.resourceType === 'doc' && uploadedFiles[fileIndex]) {
        const f = uploadedFiles[fileIndex];
        itemFile = f;
        downloadUrl = `/uploads/library/${f.filename}`;
        fileType = path.extname(f.originalname).replace('.', '').toUpperCase() || 'FILE';
        const sizeMB = f.size / (1024 * 1024);
        fileSize = sizeMB >= 1 ? `${sizeMB.toFixed(1)} MB` : `${Math.max(1, (f.size / 1024).toFixed(0))} KB`;
        fileIndex++;
      }

      const itemSubCategory = item.subCategory || subCategory || 'lecture_slide';
      const itemIsReference = itemSubCategory === 'reference' ? true : (isReference === 'true' || isReference === true);

      const insertRes = await client.query(
        `INSERT INTO admin_library_resources 
         (faculty_majors, academic_year, semester, subject_name, curriculum_subject_code,
          is_reference, sub_category, is_published, resource_type, title, file_type, 
          file_size, download_url, embed_url, duration, author, related_codes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::text[])
         RETURNING id`,
        [
          Array.isArray(parsedMajors) && parsedMajors.length > 0 ? parsedMajors : ['Hệ Thống Thông Tin'],
          Number(year) || 1,
          Number(semester) || 1,
          subject.trim(),
          subjectCode ? subjectCode.trim() : null,
          itemIsReference,
          itemSubCategory,
          isPublished === 'true' || isPublished === true,
          item.resourceType || 'doc',
          (item.title || subject).trim(),
          fileType,
          fileSize,
          downloadUrl,
          embedUrl,
          duration,
          author ? author.trim() : (req.user?.name || req.user?.full_name || 'Ban Đào Tạo'),
          relatedCodes,
        ]
      );
      insertedIds.push(insertRes.rows[0].id);
      if (itemFile) {
        toIndex.push({
          libraryId: insertRes.rows[0].id,
          file: itemFile,
          subject: subject.trim(),
          title: (item.title || subject).trim(),
          published: isPublished === 'true' || isPublished === true,
        });
      }
    }

    await client.query('COMMIT');

    // [Q2] Tách chữ + chia đoạn cho các file vừa tải (lỗi ở bước này không làm hỏng việc lưu học liệu)
    const adminUserId = getAuthUserId(req);
    let indexed = 0;
    for (const job of toIndex) {
      const r = await indexLibraryFile({ ...job, adminUserId, pregenerate: wantsPregenerate(req.body?.pregenerate) }).catch((e) => {
        console.warn('[Q2] Không tách được chữ học liệu', job.libraryId, e.message);
        return { indexed: false };
      });
      if (r.indexed) indexed += 1;
    }
    res.json({ success: true, count: insertedIds.length, ids: insertedIds, indexed });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    // Dọn các file đã ghi xuống đĩa nếu lưu CSDL thất bại
    (req.files || []).forEach((f) => {
      try { if (f.path && fs.existsSync(f.path)) fs.unlinkSync(f.path); } catch (e) {}
    });
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  } finally {
    if (client) client.release();
  }
});

// =============================================================================
// 5. NẠP ĐỀ THI / BỘ THẺ TỪ EXCEL VÀO HỆ THỐNG
// =============================================================================
router.post('/exams/upload-excel', requireAdmin, pool.keepScope(memoryUpload.single('file')), async (req, res) => {
  const client = await pool.connect();
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Vui lòng đính kèm file Excel đề thi!' });
    }

    const {
      title,
      subjectName,
      subjectCode,
      facultyMajor,
      academicYear,
      semester,
      durationMinutes,
      passScore,
      examType 
    } = req.body;

    if (!title?.trim() || !subjectName?.trim()) {
      return res.status(400).json({ success: false, message: 'Thiếu tiêu đề đề thi hoặc tên môn học!' });
    }

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = xlsx.utils.sheet_to_json(sheet, { header: 1 });

    if (!rawData || rawData.length < 2) {
      return res.status(400).json({ success: false, message: 'File Excel rỗng hoặc không có dữ liệu!' });
    }

    // Fuzzy matching để định vị cột linh hoạt
    let headerIdx = -1;
    let colMap = { q: -1, a: -1, b: -1, c: -1, d: -1, ans: -1, exp: -1, front: -1, back: -1 };

    const aliases = {
      q: ["câu hỏi", "cau hoi", "question", "q", "nội dung", "de bai", "đề bài"],
      a: ["đáp án a", "dap an a", "a", "phương án a", "opt a", "option a"],
      b: ["đáp án b", "dap an b", "b", "phương án b", "opt b", "option b"],
      c: ["đáp án c", "dap an c", "c", "phương án c", "opt c", "option c"],
      d: ["đáp án d", "dap an d", "d", "phương án d", "opt d", "option d"],
      ans: ["đáp án đúng", "dap an dung", "đáp án", "dap an", "answer", "key", "đúng", "correct"],
      exp: ["giải thích", "giai thich", "explain", "ghi chú", "note", "lời giải"],
      front: ["mặt trước", "mat truoc", "thuật ngữ", "thuat ngu", "front", "term"],
      back: ["mặt sau", "mat sau", "định nghĩa", "dinh nghia", "back", "definition", "nghĩa"]
    };

    for (let r = 0; r < Math.min(10, rawData.length); r++) {
      const row = (rawData[r] || []).map(cell => String(cell || '').trim().toLowerCase());
      
      // Nếu dòng này có chứa bất kỳ từ khóa chính nào
      if (row.some(c => c.includes('câu hỏi') || c.includes('mặt trước') || c.includes('thuật ngữ'))) {
        headerIdx = r;
        // [EX3] Khớp nguyên văn trước, rồi mới khớp "có chứa" (chỉ với từ khóa từ 3 ký tự), mỗi cột dùng một lần.
        // Trước đây "câu hỏi" chứa chữ "c" nên bị coi là cột phương án C, và "đáp án a" chứa "đáp án" nên bị coi là
        // cột đáp án đúng -> phương án C sai nội dung, đáp án đúng luôn thành A.
        const cells = row.map((c) => c.replace(/[.:)(]/g, '').trim());
        const used = new Set();
        const take = (test) => {
          for (const [key, patterns] of Object.entries(aliases)) {
            if (colMap[key] !== -1) continue;
            for (const p of patterns) {
              const idx = cells.findIndex((c, i) => c && !used.has(i) && test(c, p));
              if (idx === -1) continue;
              colMap[key] = idx;
              used.add(idx);
              break;
            }
          }
        };
        take((c, p) => c === p);
        take((c, p) => p.length >= 3 && c.includes(p));
        break;
      }
    }

    if (headerIdx === -1) {
      return res.status(400).json({ success: false, message: 'Không nhận diện được dòng tiêu đề cột trong file Excel (Cần cột "Câu hỏi" hoặc "Mặt trước").' });
    }

    const parsedItems = [];
    for (let r = headerIdx + 1; r < rawData.length; r++) {
      const row = rawData[r];
      if (!row || row.length === 0) continue;

      if (examType === 'multiple_choice') {
        const questionText = colMap.q !== -1 ? String(row[colMap.q] || '').trim() : '';
        const optA = colMap.a !== -1 ? String(row[colMap.a] || '').trim() : '';
        const optB = colMap.b !== -1 ? String(row[colMap.b] || '').trim() : '';
        const optC = colMap.c !== -1 ? String(row[colMap.c] || '').trim() : '...';
        const optD = colMap.d !== -1 ? String(row[colMap.d] || '').trim() : '...';
        
        let correctOpt = colMap.ans !== -1 ? String(row[colMap.ans] || 'A').trim().toUpperCase() : 'A';
        if (!['A', 'B', 'C', 'D'].includes(correctOpt)) correctOpt = 'A';
        
        const explanation = colMap.exp !== -1 ? String(row[colMap.exp] || '').trim() : '';

        if (questionText && optA && optB) {
          parsedItems.push({
            questionText,
            options: { A: optA, B: optB, C: optC, D: optD },
            answer: correctOpt,
            explain: explanation
          });
        }
      } else {
        // Flashcard
        const frontText = colMap.front !== -1 ? String(row[colMap.front] || '').trim() : (colMap.q !== -1 ? String(row[colMap.q] || '').trim() : '');
        const backText = colMap.back !== -1 ? String(row[colMap.back] || '').trim() : (colMap.exp !== -1 ? String(row[colMap.exp] || '').trim() : '');

        if (frontText && backText) {
          parsedItems.push({
            frontText,
            backText,
            explanation: backText
          });
        }
      }
    }

    if (parsedItems.length === 0) {
      return res.status(400).json({ success: false, message: 'Không bóc tách được dòng câu hỏi hoặc thẻ hợp lệ nào từ file!' });
    }

    // Transaction
    await client.query('BEGIN');

    // Tạo Header Đề thi
    const majors = readMajors(req.body.facultyMajors) || []; // [ST1] một đề dùng cho nhiều ngành
    const examRes = await client.query(
      `INSERT INTO exam_tests 
        (title, subject_name, subject_code, faculty_major, academic_year, semester, 
         duration_minutes, pass_score, total_questions, is_published, exam_type, faculty_majors, related_codes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10, $11::text[], $12::text[])
       RETURNING id`,
      [
        title.trim(),
        subjectName.trim(),
        subjectCode ? subjectCode.trim() : null,
        majors[0] || facultyMajor || 'Hệ Thống Thông Tin',
        Number(academicYear) || 1,
        Number(semester) || 1,
        examType === 'multiple_choice' ? (Number(durationMinutes) || 45) : 0,
        examType === 'multiple_choice' ? (Number(passScore) || 5) : 0,
        parsedItems.length,
        examType,
        majors,
        readCodes(req.body.relatedCodes, subjectCode) || [],
      ]
    );
    const examId = examRes.rows[0].id;

    // [EX2] Lưu câu hỏi & nối bảng; câu đã có trong ngân hàng thì dùng lại
    const total = await saveExamQuestions(client, {
      examId,
      subject: subjectName.trim(),
      subjectCode: subjectCode || null,
      items: parsedItems.map((item) => (examType === 'multiple_choice'
        ? { question: item.questionText, options: item.options, answer: item.answer, explain: item.explain }
        : {
            question: item.frontText, options: {}, answer: '', explain: item.backText,
            flashcard: { front: item.frontText, back: item.backText },
          })),
    });

    await client.query('COMMIT');
    res.json({
      success: true,
      message: `Đã nạp tự động thành công bộ đề "${title}" gồm ${total} mục!`
    });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error instanceof ExamQuestionConflict) return res.status(error.status).json({ success: false, message: error.message, rows: error.rows });
    console.error('Lỗi upload Excel câu hỏi:', error);
    res.status(errorStatus(error)).json({ success: false, message: publicError(error) });
  } finally {
    client.release();
  }
});

// =============================================================================
// 6. CẬP NHẬT THÔNG TIN HỌC LIỆU / ĐỀ THI
// =============================================================================
router.put('/:id', requireAdmin, pool.keepScope(upload.single('file')), async (req, res) => {
  try {
    const rawId = String(req.params.id);
    const isExam = rawId.startsWith('exam_');
    const realId = isExam ? Number(rawId.replace('exam_', '')) : Number(rawId);

    const {
      title,
      subject,
      subjectCode,
      facultyMajors,
      year,
      semester,
      isReference,
      subCategory,
      isPublished,
      author,
      embedUrl,
    } = req.body;

    const parsedMajors = readMajors(facultyMajors);
    const relatedCodes = readCodes(req.body.relatedCodes, subjectCode) ?? null; // không gửi -> giữ nguyên

    if (isExam) {
      const majorName = Array.isArray(parsedMajors) && parsedMajors.length > 0 ? parsedMajors[0] : 'Hệ Thống Thông Tin';
      const result = await pool.query(
        `UPDATE exam_tests 
         SET title = $1, subject_name = $2, subject_code = $3,
             faculty_major = $4, academic_year = $5, semester = $6,
             is_published = $7, faculty_majors = $9::text[], related_codes = COALESCE($10::text[], related_codes)
         WHERE id = $8 RETURNING *`,
        [
          title.trim(),
          subject.trim(),
          subjectCode ? subjectCode.trim() : null,
          majorName,
          Number(year) || 1,
          Number(semester) || 1,
          isPublished === 'true' || isPublished === true,
          realId,
          parsedMajors || [],
          relatedCodes,
        ]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy đề thi!' });
      }
      return res.json({ success: true, message: 'Cập nhật đề thi thành công!', data: result.rows[0] });
    }

    let updateQuery = `
      UPDATE admin_library_resources
      SET title = $1, subject_name = $2, curriculum_subject_code = $3,
          faculty_majors = $4, academic_year = $5, semester = $6,
          is_reference = $7, sub_category = $8, is_published = $9, author = $10
    `;
    const params = [
      title.trim(),
      subject.trim(),
      subjectCode ? subjectCode.trim() : null,
      Array.isArray(parsedMajors) && parsedMajors.length > 0 ? parsedMajors : ['Hệ Thống Thông Tin'],
      Number(year) || 1,
      Number(semester) || 1,
      isReference === 'true' || isReference === true,
      subCategory || 'lecture_slide',
      isPublished === 'true' || isPublished === true,
      author ? author.trim() : 'Ban Đào Tạo',
    ];

    if (relatedCodes) {
      params.push(relatedCodes);
      updateQuery += `, related_codes = $${params.length}::text[]`;
    }

    if (embedUrl) {
      params.push(embedUrl.trim());
      updateQuery += `, embed_url = $${params.length}`;
    }

    if (req.file) {
      const oldFileRes = await pool.query(`SELECT download_url FROM admin_library_resources WHERE id = $1`, [realId]);
      const oldUrl = oldFileRes.rows[0]?.download_url;
      if (oldUrl && oldUrl.startsWith('/uploads/library/')) {
        const oldPath = path.join(__dirname, '..', oldUrl);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }

      const sizeMB = req.file.size / (1024 * 1024);
      const sizeStr = sizeMB >= 1 ? `${sizeMB.toFixed(1)} MB` : `${Math.max(1, (req.file.size / 1024).toFixed(0))} KB`;
      const ext = path.extname(req.file.originalname).replace('.', '').toUpperCase();
      const url = `/uploads/library/${req.file.filename}`;

      params.push(url, ext, sizeStr);
      updateQuery += `, download_url = $${params.length - 2}, file_type = $${params.length - 1}, file_size = $${params.length}`;
    }

    params.push(realId);
    updateQuery += ` WHERE id = $${params.length} RETURNING *`;

    const { rows } = await pool.query(updateQuery, params);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy học liệu!' });
    }

    // [Q2] Thay file (tài liệu A -> B): chia đoạn lại, giữ câu của đoạn không đổi; [QB1] đoạn sửa nhẹ nhận lại câu cũ;
    // [QB2] đoạn mới chỉ sinh sẵn câu khi Admin chọn, còn lại sinh khi SV học tới.
    // Không thay file: chỉ cập nhật trạng thái đăng (đoạn của học liệu chưa đăng không cấp câu cho bài hằng ngày).
    const published = isPublished === 'true' || isPublished === true;
    let questionBank = null;
    if (req.file) {
      questionBank = await indexLibraryFile({
        libraryId: realId,
        file: req.file,
        subject: subject.trim(),
        title: title.trim(),
        published,
        adminUserId: getAuthUserId(req),
        pregenerate: wantsPregenerate(req.body?.pregenerate),
      }).catch((e) => {
        console.warn('[Q2] Không tách được chữ học liệu', realId, e.message);
        return { indexed: false };
      });
    } else {
      await pool
        .query(`UPDATE doc_index SET visibility = $1, title = $2, subject = $3, updated_at = CURRENT_TIMESTAMP WHERE doc_key = $4`, [
          published ? 'public' : 'draft',
          title.trim().slice(0, 255),
          subject.trim().slice(0, 150),
          `lib:${realId}`,
        ])
        .catch(() => {});
    }

    res.json({ success: true, message: 'Cập nhật học liệu thành công!', data: rows[0], questionBank });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// =============================================================================
// 7. XÓA HỌC LIỆU
// =============================================================================
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const rawId = String(req.params.id);
    const isExam = rawId.startsWith('exam_');
    const realId = isExam ? Number(rawId.replace('exam_', '')) : Number(rawId);

    if (isExam) {
      await deleteExam(pool, realId); // [EX2]
    } else {
      const findRes = await pool.query(`SELECT download_url FROM admin_library_resources WHERE id = $1`, [realId]);
      if (findRes.rows.length > 0) {
        const fileUrl = findRes.rows[0].download_url;
        if (fileUrl && fileUrl.startsWith('/uploads/library/')) {
          const filePath = path.join(__dirname, '..', fileUrl);
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        }
      }
      await pool.query(`DELETE FROM admin_library_resources WHERE id = $1`, [realId]);
      // [Q2] Bỏ liên kết đoạn (câu hỏi KHÔNG bị xóa: tài liệu khác có cùng đoạn vẫn dùng được)
      await removeDocument(`lib:${realId}`).catch(() => {});
    }

    res.json({ success: true, message: 'Đã xóa thành công' });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

// =============================================================================
// 8. LẤY DANH SÁCH NGÀNH CHUẨN
// =============================================================================
router.get('/majors', async (req, res) => {
  try {
    const query = `
      SELECT DISTINCT major_name AS name 
      FROM faculty_majors 
      WHERE major_name IS NOT NULL AND major_name <> '' AND COALESCE(is_active, true) = TRUE -- [KH1] bỏ ngành đã khóa
      ORDER BY name ASC
    `;
    const { rows } = await pool.query(query);
    const majors = rows.map((r) => r.name.trim());

    res.json({
      success: true,
      data: majors.length > 0 ? majors : ["Hệ Thống Thông Tin"]
    });
  } catch (error) {
    console.error('Lỗi library.routes:', error);
    res.status(errorStatus(error)).json({ success: false, error: publicError(error) });
  }
});

module.exports = router;