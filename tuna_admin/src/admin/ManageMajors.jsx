// src/admin/ManageMajors.jsx
import { useState, useEffect, useCallback, useMemo } from "react";
import { useBusy } from "./useBusy";
import { MoreFilters, FilterSelect, SearchBox } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";
import { cohortLabel, splitCohorts, isAllCohorts, compactCohorts } from "./cohort"; // [KH2] một ngành áp dụng nhiều khóa

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

export const ManageMajors = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [majors, setMajors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterDuration, setFilterDuration] = useState("all");
  const [filterModel, setFilterModel] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingMajor, setEditingMajor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [openCohortRow, setOpenCohortRow] = useState(null); // [UI-MJ2] ngành đang mở đủ danh sách khóa ("+N")

  const [formData, setFormData] = useState({
    major_code: "",
    major_name: "",
    applied_cohort: "KHÓA 2023",
    total_years: 4,
    semesters_per_year: 3,
    total_credits_required: 130,
    is_active: true,
  });

  const getHeaders = useCallback(() => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("admin_token") || localStorage.getItem("token") || ""}`,
  }), []);

  const fetchMajors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/majors`, { headers: getHeaders() });
      const d = await res.json();
      if (d.success) setMajors(d.data || []);
    } catch (err) {
      console.error("Lỗi nạp danh sách ngành:", err);
    } finally {
      setLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    fetchMajors();
  }, [fetchMajors]);

  const handleOpenModal = (item = null) => {
    if (item) {
      setEditingMajor(item);
      setFormData({
        major_code: item.major_code,
        major_name: item.major_name,
        applied_cohort: item.applied_cohort || "ALL",
        total_years: parseFloat(item.total_years) || 4,
        semesters_per_year: parseInt(item.semesters_per_year, 10) || 3,
        total_credits_required: parseInt(item.total_credits_required, 10) || 130,
        is_active: item.is_active ?? true,
      });
    } else {
      setEditingMajor(null);
      setFormData({
        major_code: "",
        major_name: "",
        applied_cohort: "KHÓA 2023",
        total_years: 4,
        semesters_per_year: 3,
        total_credits_required: 130,
        is_active: true,
      });
    }
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();

    const newYears = parseFloat(formData.total_years) || 4;
    const newSemPerYear = parseInt(formData.semesters_per_year, 10) || 3;
    const newTotalSemesters = Math.ceil(newYears * newSemPerYear);
    // [KH2] Nhiều khóa cách nhau bằng dấu phẩy; trống hoặc ALL = mọi khóa
    const cohortList = splitCohorts(formData.applied_cohort);
    const badCohort = !isAllCohorts(formData.applied_cohort) && cohortList.find((c) => c.replace(/\D/g, "").length < 2);
    if (badCohort) {
      showToast(`Khóa "${badCohort}" không hợp lệ: cần có số khóa, VD K23 hoặc Khóa 2023.`);
      return;
    }
    const finalCohort = isAllCohorts(formData.applied_cohort) ? "ALL" : cohortList.join(", ");

    if (editingMajor && Number(editingMajor.subject_count) > 0) {
      const oldYears = parseFloat(editingMajor.total_years) || 4;
      const oldSemPerYear = parseInt(editingMajor.semesters_per_year, 10) || 3;
      const oldTotalSemesters = Math.ceil(oldYears * oldSemPerYear);

      if (newTotalSemesters < oldTotalSemesters) {
        const confirmReduce = window.confirm(
          `Cảnh báo: Ngành này đang có ${editingMajor.subject_count} môn học trong CTĐT.\n` +
          `Việc giảm từ ${oldTotalSemesters} học kỳ xuống ${newTotalSemesters} học kỳ có thể làm ẩn các môn thuộc những kỳ vượt mức.\n` +
          `Bạn vẫn muốn lưu thay đổi này?`
        );
        if (!confirmReduce) return;
      }
    }

    setSaving(true);
    try {
      const isEdit = !!editingMajor;
      const url = isEdit ? `${API_BASE}/majors/${editingMajor.id}` : `${API_BASE}/majors`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify({
          ...formData,
          applied_cohort: finalCohort,
          total_years: newYears,
          semesters_per_year: newSemPerYear,
          total_credits_required: parseInt(formData.total_credits_required, 10) || 130,
        }),
      });
      const d = await res.json();
      if (d.success) {
        hideToast(); // bỏ thông báo lỗi cũ (nếu có) khi đã lưu được
        setShowModal(false);
        fetchMajors();
      } else {
        showToast("Lỗi: " + (d.message || "Không thể lưu cấu hình ngành"));
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (...args) => runBusy("handleDelete", () => handleDeleteImpl(...args));


  const handleDeleteImpl = async (item) => {
    if (Number(item.subject_count) > 0) {
      showToast(`Không thể xóa ngành "${item.major_name}" vì đang có ${item.subject_count} học phần trong khung CTĐT!`);
      return;
    }
    if (!window.confirm(`Xác nhận xóa hoàn toàn ngành [${item.major_code}] ${item.major_name}?`)) return;

    try {
      const res = await fetch(`${API_BASE}/majors/${item.id}`, { method: "DELETE", headers: getHeaders() });
      const d = await res.json();
      if (d.success) fetchMajors();
      else showToast("Lỗi: " + d.message);
    } catch (e) {
      showToast("Lỗi kết nối máy chủ khi xóa");
    }
  };

  const filteredMajors = useMemo(() => {
    return majors.filter((m) => {
      const matchSearch =
        m.major_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.major_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.applied_cohort?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchDuration =
        filterDuration === "all" || parseFloat(m.total_years) === parseFloat(filterDuration);
      const matchModel =
        filterModel === "all" || parseInt(m.semesters_per_year, 10) === parseInt(filterModel, 10);
      return matchSearch && matchDuration && matchModel;
    });
  }, [majors, searchTerm, filterDuration, filterModel]);

  const previewTotalSemesters = Math.ceil(
    (parseFloat(formData.total_years) || 0) * (parseInt(formData.semesters_per_year, 10) || 0)
  );

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="w-100 d-flex flex-column pb-5" style={{ color: "#0f172a" }}>
      <div className="panel d-flex flex-column gap-3">
        <div className="bar">
          <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Tìm mã, tên ngành hoặc khóa" />
          <MoreFilters
            count={(filterDuration !== "all") + (filterModel !== "all")}
            onReset={() => { setFilterDuration("all"); setFilterModel("all"); }}
          >
            <FilterSelect label="Thời gian đào tạo" value={filterDuration} onChange={setFilterDuration}>
              <option value="all">Tất cả</option>
              <option value="3">3 năm</option>
              <option value="3.5">3,5 năm</option>
              <option value="4">4 năm</option>
              <option value="4.5">4,5 năm</option>
              <option value="5">5 năm</option>
            </FilterSelect>
            <FilterSelect label="Số học kỳ mỗi năm" value={filterModel} onChange={setFilterModel}>
              <option value="all">Tất cả</option>
              <option value="2">2 học kỳ</option>
              <option value="3">3 học kỳ</option>
              <option value="4">4 học kỳ</option>
            </FilterSelect>
          </MoreFilters>
          <button type="button" onClick={() => handleOpenModal()} className="btn btn-primary rounded-pill px-3 fw-bold d-inline-flex align-items-center gap-1.5 border-0" style={{ background: "#185bf0" }}>
            <i className="bi bi-plus-lg" aria-hidden="true"></i>
            <span>Thêm ngành</span>
          </button>
        </div>
        <span className="cell-sub">{filteredMajors.length} ngành, {majors.reduce((acc, cur) => acc + (Number(cur.subject_count) || 0), 0)} môn học</span>

        <div className="table-responsive" style={{ minHeight: "260px" }}>
          <table className="table table-cards align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Ngành</th>
                <th>Khóa</th>
                <th>Thời gian</th>
                <th>Tín chỉ</th>
                <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "13px" }}>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-5 text-muted">
                    <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                    Đang nạp dữ liệu ngành...
                  </td>
                </tr>
              ) : filteredMajors.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-5 text-muted">
                    <i className="bi bi-inbox fs-2 d-block text-secondary opacity-50 mb-1"></i>
                    Không tìm thấy ngành đào tạo nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredMajors.map((item) => {
                  const years = parseFloat(item.total_years) || 4;
                  const semPerYear = parseInt(item.semesters_per_year, 10) || 3;

                  return (
                    <tr key={item.id}>
                      <td className="td-main">
                        <span className="cell-title">{item.major_name}</span>
                        <span className="cell-sub">Mã {item.major_code}</span>
                      </td>
                      {/* [UI-MJ2] Khóa gọn 1 dòng: 1–2 khóa hiện đủ, nhiều khóa liên tiếp -> "Khóa 2022 – 2026", rời rạc -> 2 khóa đầu + "+N" (bấm để xem đủ) */}
                      <td>
                        {(() => {
                          const cc = compactCohorts(item.applied_cohort);
                          const chipStyle = { fontSize: "12px", backgroundColor: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" };
                          const chip = (label) => (
                            <span key={label} className="rounded-pill border px-2 py-0.5 fw-bold text-nowrap" style={chipStyle}>{label}</span>
                          );
                          const isOpen = openCohortRow === item.id;
                          return (
                            <>
                              <div
                                className="d-inline-flex flex-wrap align-items-center gap-1"
                                title={cc.kind === "all" ? "Áp dụng cho mọi khóa đang mở" : cc.full.join(", ")}
                              >
                                {cc.kind === "all" && chip("Mọi khóa đang mở")}
                                {cc.kind === "list" && cc.shown.map(chip)}
                                {cc.kind === "range" && (
                                  <>
                                    {chip(`Khóa ${cc.from} – ${cc.to}`)}
                                    <small className="text-secondary fw-semibold text-nowrap" style={{ fontSize: "12px" }}>{cc.count} khóa</small>
                                  </>
                                )}
                                {cc.kind === "more" && (
                                  <>
                                    {cc.shown.map(chip)}
                                    <button
                                      type="button"
                                      onClick={() => setOpenCohortRow(isOpen ? null : item.id)}
                                      aria-expanded={isOpen}
                                      aria-label={isOpen ? "Thu gọn danh sách khóa" : `Xem thêm ${cc.rest} khóa`}
                                      className="btn btn-sm rounded-pill border px-2 py-0 fw-bold text-nowrap shadow-none"
                                      style={{ ...chipStyle, backgroundColor: isOpen ? "#dbeafe" : "#ffffff" }}
                                    >
                                      {isOpen ? "Thu gọn" : `+${cc.rest}`}
                                    </button>
                                  </>
                                )}
                              </div>
                              {cc.kind === "more" && isOpen && (
                                <div className="d-flex flex-wrap gap-1 mt-1" style={{ maxWidth: "240px" }}>
                                  {cc.full.slice(cc.shown.length).map(chip)}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </td>
                      <td>{String(years).replace(".", ",")} năm, {semPerYear} kỳ/năm</td>
                      <td data-label="Tín chỉ">{item.total_credits_required || 130}</td>
                      <td className="td-act">
                        <div className="d-flex align-items-center justify-content-end gap-1.5">
                          <button
                            onClick={() => handleOpenModal(item)}
                            className="btn btn-sm btn-light rounded-circle border p-0 d-inline-flex align-items-center justify-content-center"
                            style={{ width: "30px", height: "30px" }}
                            title="Sửa ngành"
                            aria-label={`Sửa ngành ${item.major_name}`}
                          >
                            <i className="bi bi-pencil-fill text-primary" style={{ fontSize: "12px" }}></i>
                          </button>
                          <button
                            onClick={() => handleDelete(item)} disabled={isBusy("handleDelete")}
                            className="btn btn-sm btn-light rounded-circle border p-0 d-inline-flex align-items-center justify-content-center"
                            style={{ width: "30px", height: "30px" }}
                            title="Xóa ngành"
                            aria-label={`Xóa ngành ${item.major_name}`}
                          >
                            <i className="bi bi-trash3-fill text-danger" style={{ fontSize: "12px" }}></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. MODAL THÊM / SỬA NGÀNH */}
      {showModal && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(6px)",
            zIndex: 1065,
            padding: "20px",
          }}
        >
          <div
            className="bg-white rounded-4 shadow-2xl overflow-hidden w-100 border-0 d-flex flex-column"
            style={{ maxWidth: "520px", animation: "fadeIn 0.2s ease-out" }}
          >
            <div
              className="d-flex align-items-center justify-content-between px-4 py-3 border-bottom bg-white"
              style={{ borderColor: "#f1f5f9" }}
            >
              <div className="d-flex align-items-center gap-3">
                <div
                  className="rounded-3 d-flex align-items-center justify-content-center text-white flex-shrink-0 shadow-xs"
                  style={{
                    width: "40px",
                    height: "40px",
                    background: "linear-gradient(135deg, #185bf0 0%, #0d9488 100%)",
                  }}
                >
                  <i className={`bi ${editingMajor ? "bi-pencil-square" : "bi-plus-lg"} fs-5`}></i>
                </div>
                <div>
                  <h6 className="fw-black mb-0 text-slate-900" style={{ fontSize: "15.5px", letterSpacing: "-0.2px" }}>
                    {editingMajor ? "Sửa ngành" : "Thêm ngành"}
                  </h6>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn btn-sm btn-light rounded-circle p-0 d-flex align-items-center justify-content-center border-0 text-secondary"
                style={{ width: "32px", height: "32px", backgroundColor: "#f8fafc" }}
              >
                <i className="bi bi-x-lg" style={{ fontSize: "12px" }}></i>
              </button>
            </div>

            <form onSubmit={handleSave} className="d-flex flex-column m-0">
              <div className="px-4 py-3.5 d-flex flex-column gap-3">
                
                {/* Hàng 1: Mã ngành & Tên ngành */}
                <div className="row g-3">
                  <div className="col-5">
                    <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                      Mã ngành *
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!!editingMajor}
                      placeholder="7480104"
                      value={formData.major_code}
                      onChange={(e) => setFormData({ ...formData, major_code: e.target.value })}
                      className="form-control rounded-3 fw-bold font-monospace text-primary border"
                      style={{ height: "40px", fontSize: "13px", borderColor: "#cbd5e1" }}
                    />
                  </div>
                  <div className="col-7">
                    <label className="form-label text-secondary fw-bold mb-1.5" style={{ fontSize: "12px" }}>
                      Tên ngành *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Hệ Thống Thông Tin"
                      value={formData.major_name}
                      onChange={(e) => setFormData({ ...formData, major_name: e.target.value })}
                      className="form-control rounded-3 fw-bold text-dark border"
                      style={{ height: "40px", fontSize: "13px", borderColor: "#cbd5e1" }}
                    />
                  </div>
                </div>

                {/* Hàng 2: Khóa Tuyển Sinh Áp Dụng (Nhập nguyên văn) & Cấu trúc kỳ học */}
                <div className="row g-3">
                  <div className="col-12 col-sm-6">
                    <label className="form-label text-secondary fw-bold mb-1.5 d-block text-truncate" style={{ fontSize: "12px" }}>
                      Khóa áp dụng *
                    </label>
                    <input
                      type="text"
                      required
                      id="mj-cohorts"
                      placeholder="VD: K22, K23, Khóa 2024 (ALL = mọi khóa)"
                      aria-describedby="mj-cohorts-hint"
                      value={formData.applied_cohort}
                      onChange={(e) => setFormData({ ...formData, applied_cohort: e.target.value })}
                      className="form-control rounded-3 fw-bold font-monospace text-primary border"
                      style={{ height: "40px", fontSize: "13px", borderColor: "#cbd5e1" }}
                    />
                    <div id="mj-cohorts-hint" className="d-flex flex-wrap align-items-center gap-1 mt-1.5" style={{ fontSize: "12px" }}>
                      {isAllCohorts(formData.applied_cohort) ? (
                        <span className="text-secondary">Áp dụng cho mọi khóa. Nhiều khóa: cách nhau bằng dấu phẩy.</span>
                      ) : (
                        splitCohorts(formData.applied_cohort).map((c) => {
                          const bad = c.replace(/\D/g, "").length < 2;
                          return (
                            <span key={c} className="rounded-pill border px-2 py-0.5 fw-bold text-nowrap" style={bad ? { color: "#b91c1c", backgroundColor: "#fef2f2", borderColor: "#fecaca" } : { color: "#1d4ed8", backgroundColor: "#eff6ff", borderColor: "#bfdbfe" }}>
                              {bad ? `"${c}" thiếu số khóa` : cohortLabel(c)}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="col-12 col-sm-6">
                    <label className="form-label text-secondary fw-bold mb-1.5 d-block text-truncate" style={{ fontSize: "12px" }}>
                      Số học kỳ mỗi năm
                    </label>
                    <select
                      value={formData.semesters_per_year}
                      onChange={(e) => setFormData({ ...formData, semesters_per_year: Number(e.target.value) })}
                      className="form-select rounded-3 fw-semibold border text-dark"
                      style={{ height: "40px", fontSize: "13px", borderColor: "#cbd5e1" }}
                    >
                      <option value={2}>2 học kỳ</option>
                      <option value={3}>3 học kỳ (thường dùng)</option>
                      <option value={4}>4 học kỳ</option>
                    </select>
                  </div>
                </div>

                {/* Hàng 3: Thời gian đào tạo & Tổng tín chỉ */}
                <div className="row g-3">
                  <div className="col-12 col-sm-6">
                    <label className="form-label text-secondary fw-bold mb-1.5 d-block text-truncate" style={{ fontSize: "12px" }}>
                      Thời gian đào tạo
                    </label>
                    <div className="input-group">
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="7"
                        required
                        value={formData.total_years}
                        onChange={(e) => setFormData({ ...formData, total_years: parseFloat(e.target.value) || 0 })}
                        className="form-control rounded-start-3 fw-bold text-center border"
                        style={{ height: "40px", fontSize: "14px", borderColor: "#cbd5e1" }}
                      />
                      <span className="input-group-text bg-light text-secondary fw-semibold border border-start-0" style={{ borderColor: "#cbd5e1", fontSize: "12px" }}>
                        Năm
                      </span>
                    </div>
                  </div>

                  <div className="col-12 col-sm-6">
                    <label className="form-label text-secondary fw-bold mb-1.5 d-block text-truncate" style={{ fontSize: "12px" }}>
                      Tín chỉ để tốt nghiệp *
                    </label>
                    <div className="input-group">
                      <input
                        type="number"
                        min="50"
                        max="250"
                        required
                        value={formData.total_credits_required}
                        onChange={(e) => setFormData({ ...formData, total_credits_required: Number(e.target.value) })}
                        className="form-control rounded-start-3 fw-bold font-monospace border"
                        style={{ height: "40px", fontSize: "14px", borderColor: "#cbd5e1" }}
                      />
                      <span className="input-group-text bg-light text-primary fw-bold border border-start-0" style={{ borderColor: "#cbd5e1", fontSize: "12px" }}>
                        Tín chỉ
                      </span>
                    </div>
                  </div>
                </div>

                {/* Hàng 4: Chọn nhanh năm */}
                <div className="d-flex align-items-center gap-1.5 pt-0.5">
                  <span className="text-secondary fw-semibold" style={{ fontSize: "12px" }}>
                    Chọn nhanh:
                  </span>
                  {[
                    { val: 3.5, label: "3.5 Năm" },
                    { val: 4, label: "4.0 Năm" },
                    { val: 4.5, label: "4.5 Năm" },
                    { val: 5, label: "5.0 Năm" },
                  ].map((item) => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setFormData({ ...formData, total_years: item.val })}
                      className={`btn btn-sm rounded-pill px-2.5 py-0.5 fw-bold border transition ${
                        parseFloat(formData.total_years) === item.val
                          ? "btn-primary text-white border-primary shadow-xs"
                          : "btn-light text-secondary border bg-white"
                      }`}
                      style={{ fontSize: "12px" }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {/* Hộp Preview Live hiển thị đúng nguyên văn chuỗi nhập */}
                <div
                  className="p-3 rounded-3 d-flex align-items-center gap-3 border"
                  style={{ backgroundColor: "#eff6ff", borderColor: "#bfdbfe" }}
                >
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: "32px", height: "32px", backgroundColor: "#dbeafe", color: "#1d4ed8" }}
                  >
                    <i className="bi bi-info-circle-fill fs-6"></i>
                  </div>
                  <div className="text-slate-700 fw-medium" style={{ fontSize: "12px", lineHeight: "1.4" }}>
                    Khóa áp dụng: <b className="text-primary">{isAllCohorts(formData.applied_cohort) ? "Mọi khóa" : splitCohorts(formData.applied_cohort).map(cohortLabel).join(", ")}</b>, học <b>{formData.total_years} năm</b>, mỗi năm <b>{formData.semesters_per_year} kỳ</b> (tổng <b>{previewTotalSemesters} học kỳ</b>).
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div
                className="modal-footer border-top px-4 py-3 d-flex justify-content-end gap-2 bg-slate-50/70"
                style={{ borderColor: "#f1f5f9" }}
              >
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn btn-light rounded-pill px-4 py-2 fw-semibold text-secondary border bg-white"
                  style={{ fontSize: "13px", height: "38px" }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary rounded-pill px-4 py-2 fw-bold text-white border-0 shadow-xs d-flex align-items-center gap-1.5"
                  style={{ fontSize: "13px", height: "38px", background: "#185bf0" }}
                >
                  {saving ? (
                    <>
                      <span className="spinner-border spinner-border-sm"></span>
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check2-circle fs-6"></i>
                      <span>{editingMajor ? "Lưu thay đổi" : "Lưu ngành"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default ManageMajors;