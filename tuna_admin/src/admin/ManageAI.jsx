// src/admin/ManageAI.jsx
import { useState, useEffect, useCallback } from "react";
import { useBusy } from "./useBusy";
import { AdminToast, useAdminToast } from "./components/AdminToast";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

const FEATURE_LABELS = {
  chat_assistant: "Hỏi đáp",
  chat: "Hỏi đáp",
  test_api: "Thử kết nối",
  daily_quiz: "Câu hỏi mỗi ngày",
  quiz: "Trắc nghiệm",
  bank_quiz: "Trắc nghiệm",
  bank_flashcard: "Thẻ ghi nhớ",
  flashcard: "Thẻ ghi nhớ",
  summary: "Tóm tắt",
};
const featureLabel = (id) => FEATURE_LABELS[id] || String(id || "Khác").replace(/_/g, " ");

export const ManageAI = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testLatency, setTestLatency] = useState(null);

  const [settingsForm, setSettingsForm] = useState({
    daily_token_limit_per_user: 15000,
    max_questions_per_gen: 5,
    enable_ai_global: true,
    cache_ttl_hours: 24,
  });

  // Gọi API an toàn, chống triệt để lỗi HTML <!DOCTYPE>
  const safeAiFetch = useCallback(async (endpoint, reqOptions = {}) => {
    const token = localStorage.getItem("admin_token") || localStorage.getItem("token") || "";
    const headers = {
      "Content-Type": "application/json",
      Authorization: token ? `Bearer ${token}` : "",
      ...(reqOptions.headers || {}),
    };

    const cleanBase = API_BASE.replace(/\/+$/, "");
    const cleanEndpoint = endpoint.replace(/^\/+/, "");
    const targetUrl = `${cleanBase}/ai/${cleanEndpoint}`;

    try {
      const res = await fetch(targetUrl, {
        ...reqOptions,
        headers,
      });

      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch (err) {
        return { success: false, message: `Server phản hồi mã ${res.status} không phải JSON` };
      }

      if (res.ok && json.success) {
        return json;
      }
      return { success: false, message: json.message || json.error || `HTTP ${res.status}` };
    } catch (err) {
      return { success: false, message: err.message || "Lỗi mạng hoặc CORS" };
    }
  }, []);

  const fetchAIStats = useCallback(async () => {
    try {
      setLoading(true);
      const result = await safeAiFetch("/stats");
      if (result && result.success) {
        setData(result);
        if (result.settings) {
          setSettingsForm({
            daily_token_limit_per_user: Number(result.settings.daily_token_limit_per_user) || 15000,
            max_questions_per_gen: Number(result.settings.max_questions_per_gen) || 5,
            enable_ai_global: result.settings.enable_ai_global !== false,
            cache_ttl_hours: Number(result.settings.cache_ttl_hours) || 24,
          });
        }
      }
    } catch (e) {
      console.error("Lỗi nạp thống kê AI:", e);
    } finally {
      setLoading(false);
    }
  }, [safeAiFetch]);

  useEffect(() => {
    fetchAIStats();
  }, [fetchAIStats]);

  // Cập nhật cấu hình hạn mức
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const result = await safeAiFetch("/settings", {
        method: "PUT",
        body: JSON.stringify(settingsForm),
      });
      if (result && result.success) {
        showToast("✅ " + (result.message || "Đã lưu chính sách hạn mức AI thành công!"));
        fetchAIStats();
      } else {
        showToast("Lỗi: " + (result?.message || "Không thể lưu cấu hình"));
      }
    } catch (e) {
      showToast("Lỗi kết nối: " + e.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle trạng thái AI
  const handleToggleGlobalAI = (...args) => runBusy("handleToggleGlobalAI", () => handleToggleGlobalAIImpl(...args));

  const handleToggleGlobalAIImpl = async () => {
    const nextStatus = !settingsForm.enable_ai_global;
    setSettingsForm((prev) => ({ ...prev, enable_ai_global: nextStatus }));

    try {
      const result = await safeAiFetch("/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled: nextStatus }),
      });

      if (!result || !result.success) {
        setSettingsForm((prev) => ({ ...prev, enable_ai_global: !nextStatus }));
        showToast("Lỗi: " + (result?.message || "Không thể chuyển trạng thái"));
      } else {
        fetchAIStats();
      }
    } catch (err) {
      setSettingsForm((prev) => ({ ...prev, enable_ai_global: !nextStatus }));
      showToast("Lỗi kết nối khi chuyển trạng thái AI");
    }
  };

  const handleClearCache = (...args) => runBusy("handleClearCache", () => handleClearCacheImpl(...args));


  const handleClearCacheImpl = async () => {
    if (!window.confirm("Xác nhận làm sạch toàn bộ bộ nhớ đệm (Cache 24h)?")) return;
    setIsClearingCache(true);
    try {
      const result = await safeAiFetch("/clear-cache", { method: "POST" });
      if (result && result.success) {
        showToast("✅ " + (result.message || "Đã dọn sạch bộ nhớ đệm AI thành công!"));
        fetchAIStats();
      } else {
        showToast("Lỗi: " + (result?.message || "Không thể xóa cache"));
      }
    } catch (e) {
      showToast("Lỗi dọn cache");
    } finally {
      setIsClearingCache(false);
    }
  };

  const handleTestAPI = (...args) => runBusy("handleTestAPI", () => handleTestAPIImpl(...args));


  const handleTestAPIImpl = async () => {
    setIsTesting(true);
    setTestLatency(null);
    try {
      const start = Date.now();
      const result = await safeAiFetch("/generate", {
        method: "POST",
        body: JSON.stringify({ prompt: "PING", isJson: false, featureType: "admin_test" }),
      });
      const latency = Date.now() - start;
      if (result && result.success) {
        setTestLatency(`${latency}ms`);
      } else {
        setTestLatency("Lỗi API");
      }
    } catch (err) {
      setTestLatency("Mất kết nối");
    } finally {
      setIsTesting(false);
      setTimeout(() => setTestLatency(null), 4000);
    }
  };

  if (loading) {
    return (
      <div className="w-100 text-center py-5">
        <div className="spinner-border text-primary mb-3" style={{ width: "2.5rem", height: "2.5rem" }}></div>
        <h6 className="fw-bold text-dark">Đang tải...</h6>
      </div>
    );
  }

  const stats = data?.stats || {};
  const totalTokens = Number(stats.total_tokens || 0);
  const promptTokens = Number(stats.prompt_tokens || 0);
  const completionTokens = Number(stats.completion_tokens || 0);
  const totalCost = Number(stats.total_cost_usd || 0);
  const totalRequests = Number(stats.total_requests || 0);

  const failedTasks = (data?.recentTasks || []).filter((t) => t.status === "error").length;
  const monthlyBudget = 10.0;
  const budgetPercent = Math.min(100, (totalCost / monthlyBudget) * 100).toFixed(1);

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="d-flex flex-column gap-3 w-100 pb-5" style={{ color: "#0f172a" }}>
      {/* 1. BẬT / TẮT */}
      <div className="panel">
        <div className="bar">
          <div className="form-check form-switch mb-0 grow">
            <input
              id="ai-global"
              className="form-check-input cursor-pointer"
              type="checkbox"
              role="switch"
              checked={settingsForm.enable_ai_global}
              onChange={handleToggleGlobalAI}
              disabled={isBusy("handleToggleGlobalAI")}
            />
            <label htmlFor="ai-global" className="form-check-label fw-bold" style={{ fontSize: "15px" }}>
              Cho sinh viên dùng AI: {settingsForm.enable_ai_global ? "đang bật" : "đang tắt"}
            </label>
          </div>
          <button type="button" disabled={isTesting || isBusy("handleTestAPI")} onClick={handleTestAPI} className="btn btn-sm btn-light border rounded-pill px-3 d-inline-flex align-items-center gap-1.5">
            {isTesting ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-broadcast" aria-hidden="true"></i>}
            Kiểm tra kết nối
          </button>
          <button type="button" disabled={isClearingCache || isBusy("handleClearCache")} onClick={handleClearCache} className="btn btn-sm btn-light border rounded-pill px-3 d-inline-flex align-items-center gap-1.5" title="Xóa các câu trả lời AI đã lưu, lần hỏi sau AI trả lời lại từ đầu">
            <i className="bi bi-trash3" aria-hidden="true"></i>
            Xóa câu trả lời đã lưu ({data?.cachedTotal || 0})
          </button>
        </div>
        {testLatency && (
          <div role="status" className={`mt-2 fw-semibold ${testLatency.includes("ms") ? "text-success" : "text-danger"}`} style={{ fontSize: "14px" }}>
            {testLatency.includes("ms") ? `Kết nối tốt, phản hồi sau ${testLatency}` : `Không kết nối được: ${testLatency}`}
          </div>
        )}
      </div>

      {/* 2. SỐ LIỆU */}
      <div className="panel">
        <div className="d-flex flex-wrap" style={{ gap: "12px 40px" }}>
          <div>
            <span className="cell-sub">Lượt dùng</span>
            <b style={{ fontSize: "22px" }}>{totalRequests.toLocaleString("vi-VN")}</b>
          </div>
          <div>
            <span className="cell-sub">Chi phí ước tính</span>
            <b style={{ fontSize: "22px" }}>{Math.round(totalCost * 25450).toLocaleString("vi-VN")} đ</b>
            <span className="cell-sub">{budgetPercent.replace(".", ",")}% của {monthlyBudget} USD mỗi tháng</span>
          </div>
          <div>
            <span className="cell-sub">Token đã dùng</span>
            <b style={{ fontSize: "22px" }}>{totalTokens.toLocaleString("vi-VN")}</b>
            <span className="cell-sub">Gửi đi {promptTokens.toLocaleString("vi-VN")}, nhận về {completionTokens.toLocaleString("vi-VN")}</span>
          </div>
        </div>
      </div>

      <div className="row g-3">
        {/* 3. GIỚI HẠN */}
        <div className="col-12 col-lg-5">
          <form onSubmit={handleSaveSettings} className="panel d-flex flex-column gap-3">
            <h2 className="fw-bold mb-0" style={{ fontSize: "16px" }}>Giới hạn sử dụng</h2>
            <label>
              <span className="form-label d-block mb-1">Token mỗi sinh viên được dùng trong ngày</span>
              <input
                type="number"
                min="1000"
                step="1000"
                required
                value={settingsForm.daily_token_limit_per_user}
                onChange={(e) => setSettingsForm({ ...settingsForm, daily_token_limit_per_user: Number(e.target.value) })}
                className="form-control form-control-sm shadow-none"
              />
              <span className="cell-sub mt-1">Khoảng {Math.floor(settingsForm.daily_token_limit_per_user / 600)} câu hỏi. Hết lượt thì chờ sang ngày sau.</span>
            </label>
            <label>
              <span className="form-label d-block mb-1">Số câu trắc nghiệm mỗi lần tạo</span>
              <select
                value={settingsForm.max_questions_per_gen}
                onChange={(e) => setSettingsForm({ ...settingsForm, max_questions_per_gen: Number(e.target.value) })}
                className="form-select form-select-sm shadow-none"
              >
                <option value="3">3 câu</option>
                <option value="5">5 câu (nên dùng)</option>
                <option value="10">10 câu</option>
              </select>
            </label>
            <label>
              <span className="form-label d-block mb-1">Giữ câu trả lời đã lưu trong</span>
              <select
                value={settingsForm.cache_ttl_hours}
                onChange={(e) => setSettingsForm({ ...settingsForm, cache_ttl_hours: Number(e.target.value) })}
                className="form-select form-select-sm shadow-none"
              >
                <option value="6">6 giờ</option>
                <option value="12">12 giờ</option>
                <option value="24">24 giờ (nên dùng)</option>
                <option value="48">48 giờ</option>
              </select>
            </label>
            <button type="submit" disabled={isSaving} className="btn btn-primary rounded-pill fw-bold border-0" style={{ background: "#185bf0", minHeight: "42px" }}>
              {isSaving ? "Đang lưu..." : "Lưu"}
            </button>
          </form>
        </div>

        {/* 4. AI DÙNG NHIỀU NHẤT */}
        <div className="col-12 col-lg-7">
          <div className="panel">
            <h2 className="fw-bold mb-2" style={{ fontSize: "16px" }}>Sinh viên dùng nhiều nhất</h2>
            <div className="table-responsive">
              <table className="table table-cards align-middle mb-0">
                <thead>
                  <tr>
                    <th>Sinh viên</th>
                    <th>Lượt dùng</th>
                    <th>Token</th>
                  </tr>
                </thead>
                <tbody>
                  {(!data?.topUsers || data.topUsers.length === 0) ? (
                    <tr><td colSpan="3" className="text-center py-4 text-secondary">Chưa có sinh viên nào dùng AI.</td></tr>
                  ) : (
                    data.topUsers.map((u, i) => (
                      <tr key={i}>
                        <td className="td-main" style={{ paddingRight: 0 }}>
                          <span className="cell-title">{u.user_name}</span>
                          <span className="cell-sub">{[u.student_code, u.class_name].filter(Boolean).join(", ")}</span>
                        </td>
                        <td data-label="Lượt dùng">{u.requests}</td>
                        <td data-label="Token">{Number(u.total_tokens).toLocaleString("vi-VN")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* 5. CHI TIẾT, bấm mới mở */}
      <details className="panel">
        <summary className="fw-bold cursor-pointer" style={{ fontSize: "15px" }}>Mức dùng theo chức năng</summary>
        <div className="pt-2">
          {(!data?.features || data.features.length === 0) ? (
            <span className="text-secondary">Chưa có lượt dùng nào.</span>
          ) : (
            data.features.map((f, idx) => (
              <div key={idx} className="d-flex flex-wrap justify-content-between gap-2 py-2 border-bottom" style={{ fontSize: "14px" }}>
                <b>{featureLabel(f.feature_type)}</b>
                <span className="text-secondary">{f.count} lượt, {Number(f.tokens).toLocaleString("vi-VN")} token, ${Number(f.cost).toFixed(4)}</span>
              </div>
            ))
          )}
        </div>
      </details>

      <details className="panel">
        <summary className="fw-bold cursor-pointer" style={{ fontSize: "15px" }}>
          Lần chạy gần đây{failedTasks > 0 && <span className="text-danger"> ({failedTasks} lần lỗi)</span>}
        </summary>
        <div className="pt-2">
          <button type="button" onClick={fetchAIStats} className="btn btn-sm btn-light border rounded-pill px-3 d-inline-flex align-items-center gap-1.5 mb-2">
            <i className="bi bi-arrow-clockwise" aria-hidden="true"></i>Làm mới
          </button>
          <div className="table-responsive">
            <table className="table table-cards align-middle mb-0">
              <thead>
                <tr>
                  <th>Nội dung</th>
                  <th>Thời gian</th>
                  <th>Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {(!data?.recentTasks || data.recentTasks.length === 0) ? (
                  <tr><td colSpan="3" className="text-center py-4 text-secondary">Chưa có lần chạy nào.</td></tr>
                ) : (
                  data.recentTasks.map((t) => (
                    <tr key={t.id}>
                      <td className="td-main" style={{ paddingRight: 0 }}>
                        <span className="cell-title">{t.docName || "Yêu cầu trực tiếp"}</span>
                        <span className="cell-sub">{featureLabel(t.featureId)}</span>
                      </td>
                      <td className="text-secondary">{t.createdAt}</td>
                      <td className={t.errorMessage ? "td-full" : ""}>
                        <span className={`badge rounded-pill ${t.status === "done" ? "bg-success-subtle text-success-emphasis" : t.status === "error" ? "bg-danger-subtle text-danger-emphasis" : "bg-warning-subtle text-warning-emphasis"}`}>
                          {t.status === "done" ? "Xong" : t.status === "error" ? "Lỗi" : "Đang chạy"}
                        </span>
                        {t.errorMessage && <span className="cell-sub">{t.errorMessage}</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </div>
    </>
  );
};

export default ManageAI;