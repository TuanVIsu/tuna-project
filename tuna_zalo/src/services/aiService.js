// tuna_zalo/src/services/aiService.js

// Kết nối trực tiếp đến backend Render
import { API_BASE } from "../config";

// 1. HELPER ĐỊNH DANH NGƯỜI DÙNG THEO EMAIL ĐĂNG NHẬP
export const getCurrentUserId = () => {
  try {
    const rawUser =
      localStorage.getItem("user") ||
      localStorage.getItem("user_info") ||
      localStorage.getItem("tuna_current_user");
    if (rawUser) {
      const u = JSON.parse(rawUser);
      const identity = u.email || u.user_email || u.student_code || u.zalo_id || u.id;
      if (identity && identity !== "undefined" && identity !== "null") {
        return String(identity).trim();
      }
    }

    const verifiedEmail =
      localStorage.getItem("user_email") ||
      localStorage.getItem("auth_email") ||
      localStorage.getItem("tuna_user_id");
    if (verifiedEmail && verifiedEmail !== "undefined" && verifiedEmail !== "null") {
      return String(verifiedEmail).trim();
    }
  } catch (e) {}

  return "guest_user";
};

export const getAuthHeaders = () => {
  const userId = getCurrentUserId();
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("user_token") ||
    localStorage.getItem("admin_token");

  const headers = {
    "Content-Type": "application/json",
    "x-user-id": userId,
  };

  if (token && token !== "null" && token !== "undefined") {
    headers["Authorization"] = `Bearer ${token}`;
  }

  return headers;
};

const getCommonHeaders = () => getAuthHeaders();

// Khóa cache LocalStorage độc lập theo từng Email / định danh người dùng.
// [PRIV1] Chưa xác định được người dùng -> null (không đọc/ghi cache nào), tránh dùng chung khóa "guest_user".
const getDocCacheKey = () => {
  const userId = getCurrentUserId();
  return userId === "guest_user" ? null : `tuna_cached_docs_${userId}`;
};

const getTaskCacheKey = () => {
  const userId = getCurrentUserId();
  return userId === "guest_user" ? null : `tuna_cached_tasks_${userId}`;
};

// [PRIV1] Bản cache tác vụ dùng chung mọi tài khoản (bản cũ) làm người đăng nhập sau trên cùng máy thấy bài của
// người trước. Bỏ hẳn và xóa khóa cũ còn sót lại khi app khởi động.
export const LEGACY_SHARED_TASK_KEY = "tuna_cached_tasks_master";
try {
  [LEGACY_SHARED_TASK_KEY, "tuna_cached_tasks", "tuna_cached_docs"].forEach((k) => localStorage.removeItem(k));
} catch (e) {}

const readJsonList = (key) => {
  if (!key) return [];
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
};
const writeJsonList = (key, list) => {
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
};

// Tác vụ đã lưu trong máy của ĐÚNG tài khoản đang đăng nhập (để AI Hub hiện ngay khi mở)
export const readCachedTasks = () => readJsonList(getTaskCacheKey());
export const readCachedDocs = () => readJsonList(getDocCacheKey());

// 2. HELPER FETCH & PARSE JSON AN TOÀN
const fetchWithTimeout = async (url, options = {}, timeoutMs = 60000) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (err) {
    clearTimeout(id);
    if (err.name === "AbortError") {
      throw new Error("Máy chủ phản hồi quá lâu (hơn 60s). Vui lòng thử lại!");
    }
    throw new Error("Không thể kết nối đến máy chủ. Kiểm tra mạng hoặc chờ Backend khởi động!");
  }
};

const parseJsonResponse = async (res) => {
  const contentType = res.headers.get("content-type");
  if (!contentType || !contentType.includes("application/json")) {
    throw new Error(`Server không trả về JSON hợp lệ (${res.status}). Vui lòng kiểm tra lại Backend!`);
  }
  return await res.json();
};

export const computeContentHash = async (content) => {
  const msgUint8 = new TextEncoder().encode((content || "").trim().toLowerCase());
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
};

// ==================== QUẢN LÝ TÀI LIỆU (ĐỘC LẬP THEO TÀI KHOẢN) ====================
export const fetchDocumentsFromDB = async () => {
  const cacheKey = getDocCacheKey();
  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/documents`,
      {
        headers: getCommonHeaders(),
      },
      10000
    );
    if (res.ok) {
      const json = await parseJsonResponse(res);
      if (json.success && Array.isArray(json.data)) {
        writeJsonList(cacheKey, json.data);
        return json.data;
      }
    }
  } catch (e) {
    console.warn("Dùng cache tài liệu theo user:", e.message);
  }
  return readJsonList(cacheKey);
};

export const saveDocumentToDB = async (doc) => {
  const cacheKey = getDocCacheKey();
  writeJsonList(cacheKey, [doc, ...readJsonList(cacheKey).filter((d) => d.id !== doc.id)]);

  try {
    await fetchWithTimeout(
      `${API_BASE}/documents`,
      {
        method: "POST",
        headers: getCommonHeaders(),
        body: JSON.stringify(doc),
      },
      15000
    );
  } catch (e) {}
};

export const deleteDocumentFromDB = async (id) => {
  const cacheKey = getDocCacheKey();
  if (cacheKey) writeJsonList(cacheKey, readJsonList(cacheKey).filter((d) => d.id !== id));

  try {
    await fetchWithTimeout(
      `${API_BASE}/documents/${id}`,
      {
        method: "DELETE",
        headers: getCommonHeaders(),
      },
      15000
    );
  } catch (e) {}
};

// ==================== QUẢN LÝ LỊCH SỬ TÁC VỤ (MERGE KHÔNG MẤT DỮ LIỆU) ====================
export const fetchTasksFromDB = async () => {
  const cacheKey = getTaskCacheKey();
  const localList = readJsonList(cacheKey); // [PRIV1] chỉ cache của đúng tài khoản

  try {
    const res = await fetchWithTimeout(
      `${API_BASE}/tasks`,
      {
        headers: getCommonHeaders(),
      },
      6000
    );

    if (res.ok) {
      const json = await parseJsonResponse(res);
      if (json.success && Array.isArray(json.data)) {
        // HỢP NHẤT (MERGE) THAY VÌ GHI ĐÈ
        const taskMap = new Map();
        localList.forEach((t) => {
          if (t && t.id) taskMap.set(String(t.id), t);
        });
        json.data.forEach((t) => {
          if (t && t.id) taskMap.set(String(t.id), t);
        });
        const merged = Array.from(taskMap.values());

        writeJsonList(cacheKey, merged);
        return merged;
      }
    }
  } catch (e) {
    console.warn("Dùng cache tasks:", e.message);
  }

  return localList;
};

export const saveTaskToDB = async (task) => {
  if (!task || !task.id) return;
  const cacheKey = getTaskCacheKey();
  writeJsonList(cacheKey, [task, ...readJsonList(cacheKey).filter((t) => String(t.id) !== String(task.id))]);

  try {
    await fetchWithTimeout(
      `${API_BASE}/tasks`,
      {
        method: "POST",
        headers: getCommonHeaders(),
        body: JSON.stringify(task),
      },
      8000
    );
  } catch (e) {}
};

export const deleteTaskFromDB = async (id) => {
  const cacheKey = getTaskCacheKey();
  if (cacheKey) writeJsonList(cacheKey, readJsonList(cacheKey).filter((d) => String(d.id) !== String(id)));

  try {
    await fetchWithTimeout(
      `${API_BASE}/tasks/${id}`,
      {
        method: "DELETE",
        headers: getCommonHeaders(),
      },
      8000
    );
  } catch (e) {}
};

// ==================== KHO CACHE POSTGRES ====================
// Bộ nhớ đệm 24h đã được xử lý tự động trong Backend tại route /api/ai/generate và /api/daily-quiz/generate
export const checkPostgresCache = async () => null;
export const savePostgresCache = async () => {};

// ==================== GỌI GEMINI QUA BACKEND ====================
const callGemini = async (prompt, isJson = false, featureType = "ai_feature") => {
  try {
    const userId = getCurrentUserId();

    const response = await fetchWithTimeout(
      `${API_BASE}/ai/generate`,
      {
        method: "POST",
        headers: getCommonHeaders(),
        body: JSON.stringify({
          prompt,
          isJson,
          userId,
          featureType,
        }),
      },
      60000
    );

    const data = await parseJsonResponse(response);
    if (!response.ok || !data.success) {
      throw new Error(data.error || "Lỗi máy chủ AI");
    }

    return data.text;
  } catch (error) {
    throw new Error(error.message);
  }
};

// ==================== CÁC HÀM XỬ LÝ TÁC VỤ AI ====================
export const generateQuizFromDoc = async (content, numQuestions = 5, difficulty = "Căn bản") => {
  const cleanContent = (content || "").slice(0, 15000);
  const targetCount = Number(numQuestions) || 5;

  const prompt = `Bạn là chuyên gia khảo thí. Nhiệm vụ của bạn là tạo CHÍNH XÁC ${targetCount} câu hỏi trắc nghiệm khách quan 4 lựa chọn (A, B, C, D) ở cấp độ [${difficulty}] từ tài liệu được cung cấp.

YÊU CẦU BẮT BUỘC:
1. Mảng JSON trả về PHẢI CHỨA ĐÚNG ${targetCount} phần tử (objects), không được ít hơn hoặc nhiều hơn ${targetCount}.
2. Nếu tài liệu ngắn, hãy phân tích sâu từng chi tiết, thuật ngữ, số liệu và suy luận logic để đảm bảo đủ ${targetCount} câu hỏi không trùng lặp.
3. Đáp án 'answer' chỉ ghi duy nhất 1 chữ cái: "A", "B", "C" hoặc "D".
4. Phản hồi CHỈ gồm JSON hợp lệ, không có thẻ markdown code block, không giải thích ngoài lề.

Cấu trúc mỗi object:
{
  "question": "Nội dung câu hỏi",
  "options": ["A. Nội dung A", "B. Nội dung B", "C. Nội dung C", "D. Nội dung D"],
  "answer": "A",
  "explain": "Giải thích chi tiết lý do chọn"
}

Tài liệu:
"""
${cleanContent}
"""`;

  const raw = await callGemini(prompt, true, "quiz_generator");
  const cleanRaw = raw.replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(cleanRaw);
  return Array.isArray(parsed) ? parsed : [];
};

export const generateFlashcardsFromDoc = async (content, numCards = 5, difficulty = "Căn bản") => {
  const cleanContent = (content || "").slice(0, 15000);
  const targetCount = Number(numCards) || 5;

  const prompt = `Trích xuất đúng CHÍNH XÁC ${targetCount} thẻ ghi nhớ (Flashcards) ở mức độ [${difficulty}] từ tài liệu sau. 
Yêu cầu bắt buộc: Trả về duy nhất một mảng JSON gồm đúng ${targetCount} objects, không dùng markdown:
[
  { "front": "Khái niệm / Thuật ngữ / Câu hỏi ngắn", "back": "Định nghĩa / Giải thích chi tiết" }
]

Tài liệu:
"""
${cleanContent}
"""`;

  const raw = await callGemini(prompt, true, "flashcard_generator");
  const cleanRaw = raw.replace(/```json|```/g, "").trim();
  const parsed = JSON.parse(cleanRaw);
  return Array.isArray(parsed) ? parsed : [];
};

export const summarizeFromDoc = async (content) => {
  const cleanContent = (content || "").slice(0, 15000);
  const prompt = `Hãy tóm tắt có hệ thống tài liệu sau:\n1. Tổng quan ngắn gọn.\n2. Các luận điểm trọng tâm (Gạch đầu dòng rõ ràng).\n3. Kết luận và ý nghĩa thực tiễn.\n\nTài liệu:\n"""${cleanContent}"""`;
  return await callGemini(prompt, false, "document_summary");
};

export const translateFromDoc = async (content, targetLang = "Tiếng Việt") => {
  const cleanContent = (content || "").slice(0, 15000);
  const prompt = `Dịch chuẩn xác tài liệu sau sang ${targetLang}, giữ nguyên các định dạng cấu trúc và thuật ngữ kỹ thuật chuyên ngành:\n\n"""${cleanContent}"""`;
  return await callGemini(prompt, false, "document_translation");
};

// [Q1] TẠO CÂU TỪ NGÂN HÀNG THEO ĐOẠN: server tách tài liệu thành đoạn, dùng lại câu đã có của đoạn giống nhau,
// chỉ gọi AI cho đoạn còn thiếu. Gửi đúng 1 nguồn: docId (tài liệu đã lưu), libraryId (học liệu) hoặc content.
// [LT1][LT2] mode "path": đi theo thứ tự đoạn chưa nắm; difficulty "auto": server tự chọn bậc theo kết quả làm bài.
export const generateFromDocument = async ({ kind = "quiz", difficulty = "Căn bản", count = 5, docId, libraryId, content, docName, subject, mode, goal } = {}) => {
  const body = { kind, difficulty, count: Number(count) || 5, docName, subject };
  if (mode) body.mode = mode;
  if (goal) body.goal = goal;
  if (libraryId) body.libraryId = libraryId;
  else if (docId) body.docId = docId;
  else body.content = content || "";

  const response = await fetchWithTimeout(
    `${API_BASE}/questions/from-document`,
    { method: "POST", headers: getCommonHeaders(), body: JSON.stringify(body) },
    90000
  );
  const data = await parseJsonResponse(response);
  if (!response.ok || !data.success) {
    const err = new Error(data.error || data.message || "Chưa tạo được câu hỏi từ tài liệu này.");
    err.status = response.status;
    throw err;
  }
  return data; // { data: [...], partial, stats, subject, difficulty, level }
};

// Dùng ngân hàng câu theo đoạn cho một tài liệu trong máy. excludeIds: bỏ các câu đang có (nút "Tạo thêm").
// Server cũ chưa có API mới (404 trang HTML) -> quay về cách gọi AI trực tiếp như trước.
// onMeta: nhận { difficulty, level, path } server đã chọn (bài hằng ngày theo lộ trình).
export const questionsForDoc = async (doc, { kind = "quiz", count = 5, difficulty = "Căn bản", excludeIds = [], mode, goal, onMeta } = {}) => {
  const base = { kind, difficulty, docName: doc?.name, subject: doc?.subject || doc?.name, mode, goal };
  const skip = new Set(excludeIds.filter((x) => x !== undefined && x !== null));
  const want = Math.min(20, count + skip.size);
  const pick = (res) => (res.data || []).filter((x) => !skip.has(x.id)).slice(0, count);
  try {
    let res;
    try {
      res = await generateFromDocument({ ...base, count: want, docId: doc?.id });
    } catch (e) {
      if (e.status !== 404 || !doc?.content) throw e; // tài liệu chưa lưu lên server -> gửi nội dung
      res = await generateFromDocument({ ...base, count: want, content: doc.content });
    }
    const items = pick(res);
    if (onMeta) onMeta({ difficulty: res.difficulty, level: res.level || null, path: res.stats?.path || null });
    if (items.length) return items;
    if (skip.size === 0) return [];
  } catch (e) {
    const oldServer = e.status === undefined && /JSON hợp lệ \(404\)/.test(e.message || "");
    if (!oldServer) throw e;
  }
  const level = difficulty === "auto" ? "Căn bản" : difficulty; // máy chủ cũ không tự chọn bậc
  return kind === "quiz"
    ? generateQuizFromDoc(doc?.content, count, level)
    : generateFlashcardsFromDoc(doc?.content, count, level);
};

// 3. GHI NHẬN KẾT QUẢ BÀI TẬP VỀ DB (ĐÓNG KÍN VÒNG LẶP: luật cố vấn + lịch WRR đọc lại các lượt này)
export const recordQuizAttempt = async (subject, isCorrect, questionId) => {
  try {
    if (getCurrentUserId() === "guest_user") return;
    await fetch(`${API_BASE}/exams/attempt`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        subject,
        isCorrect: Boolean(isCorrect),
        ...(Number.isInteger(questionId) ? { questionId } : {}),
      }),
    });
  } catch (e) {
    console.warn("Không thể lưu kết quả bài tập:", e.message);
  }
};

// Gửi một lượt nhiều câu (bài hằng ngày): [{ subject, isCorrect, questionId?, selected? }]
// Trả về true khi server đã lưu
export const recordQuizAnswers = async (answers = []) => {
  try {
    if (getCurrentUserId() === "guest_user" || !answers.length) return false;
    const res = await fetch(`${API_BASE}/exams/attempt`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        answers: answers.slice(0, 50).map((a) => ({
          subject: a.subject,
          isCorrect: Boolean(a.isCorrect),
          ...(Number.isInteger(a.questionId) ? { questionId: a.questionId } : {}),
          ...(a.selected ? { selected: String(a.selected).slice(0, 10) } : {}),
        })),
      }),
    });
    return res.ok;
  } catch (e) {
    console.warn("Không thể lưu kết quả bài tập:", e.message);
    return false;
  }
};

// [RB] Gợi ý học hôm nay từ hệ luật ở server
export const fetchStudyRecommendations = async ({ subjects = [], targetGoal } = {}) => {
  const response = await fetchWithTimeout(
    `${API_BASE}/student/recommendations`,
    { method: "POST", headers: getCommonHeaders(), body: JSON.stringify({ subjects: subjects.slice(0, 12), targetGoal }) },
    20000
  );
  const data = await parseJsonResponse(response);
  if (!response.ok || !data.success) throw new Error(data.error || "Không lấy được gợi ý học.");
  return data;
};
