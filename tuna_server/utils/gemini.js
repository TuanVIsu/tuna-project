// utils/gemini.js
const { GoogleGenAI } = require('@google/genai');

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1',
});

const DEFAULT_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];

// [AI-RETRY1] Danh sách model đổi được trên Render qua GEMINI_MODELS="model-a,model-b" (không cần sửa code
// khi một model quá tải lâu hoặc bị ngừng). Không đặt / đặt rỗng -> dùng DEFAULT_MODELS.
const getModels = () => {
  const list = String(process.env.GEMINI_MODELS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : DEFAULT_MODELS;
};

// Lỗi tạm thời của Google (quá tải / giới hạn tần suất / lỗi mạng ngắn) -> chờ rồi thử lại CÙNG model.
// Lỗi cố định (sai key, chặn vị trí, yêu cầu sai) -> thử lại vô ích, chuyển model ngay.
const isTransient = (err) => {
  const status = Number(err?.status || err?.code) || 0;
  const msg = String(err?.message || '');
  if ([429, 500, 503, 504].includes(status)) return true;
  if (/"code":\s*(429|500|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|DEADLINE_EXCEEDED/i.test(msg)) return true;
  return /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|fetch failed/i.test(msg);
};

// Chờ giữa các lần thử: ~1,5 s rồi ~4 s (thêm ngẫu nhiên để nhiều request không dồn cùng lúc).
// Tổng chờ tối đa ~11 s mỗi model, vẫn dưới mức chờ 90 s của app.
const RETRY_DELAYS_MS = [1500, 4000];
const jitter = (ms) => ms + Math.floor(Math.random() * 500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function generateContentWithFallback(prompt, config) {
  let lastError = null;

  for (const modelName of getModels()) {
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config,
        });

        return response.text;
      } catch (err) {
        lastError = err;
        const canRetry = attempt < RETRY_DELAYS_MS.length && isTransient(err);
        if (canRetry) {
          const wait = jitter(RETRY_DELAYS_MS[attempt]);
          console.warn(`⚠️ Model ${modelName} tạm quá tải (lần ${attempt + 1}): ${err.message}. Thử lại sau ${wait} ms...`);
          await sleep(wait);
          continue;
        }
        console.warn(`⚠️ Model ${modelName} gặp sự cố: ${err.message}. Đang chuyển model dự phòng...`);
        break;
      }
    }
  }

  throw new Error(`Tất cả model Gemini đều không khả dụng: ${lastError?.message}`);
}

module.exports = { generateContentWithFallback, _internal: { isTransient, getModels, RETRY_DELAYS_MS, ai } };
