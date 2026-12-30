// src/admin/ManageCurriculum.jsx
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useBusy } from "./useBusy";
import { SearchBox } from "./components/MoreFilters";
import { AdminToast, useAdminToast } from "./components/AdminToast";
import { cohortLabel } from "./cohort";

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

export const ManageCurriculum = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [majorMap, setMajorMap] = useState({});
  const [majors, setMajors] = useState([]);

  const [selectedMajor, setSelectedMajor] = useState("");
  const [selectedCohort, setSelectedCohort] = useState("");

  const [semestersPerYear, setSemestersPerYear] = useState(3);
  const [selectedYearTab, setSelectedYearTab] = useState(1);
  const [selectedSemester, setSelectedSemester] = useState(1);

  const [curriculumList, setCurriculumList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [uploading, setUploading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    subject_code: "",
    subject_name: "",
    credits_structure: "3(3,0,0)",
    credits: 3,
    subject_type: "mandatory",
    prerequisite: "",
  });

  const getHeaders = useCallback(() => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("admin_token") || localStorage.getItem("token") || ""}`,
  }), []);

  // 1. Nạp danh mục Ngành, Khóa và Lớp từ CSDL
  useEffect(() => {
    let isMounted = true;
    const fetchMetaOptions = async () => {
      try {
        const res = await fetch(`${API_BASE}/curriculum/meta-options`, { headers: getHeaders() });
        const d = await res.json();
        if (isMounted && d.success && d.data) {
          const mMap = d.data.majorMap || {};
          const mList = Object.keys(mMap);

          setMajorMap(mMap);
          setMajors(mList);

          if (mList.length > 0) {
            const initMajor = mList[0];
            setSelectedMajor(initMajor);
            const spy = Number(mMap[initMajor]?.semestersPerYear) || 3;
            setSemestersPerYear(spy);
            setSelectedCohort(mMap[initMajor]?.cohorts?.[0] || "");
          }
        }
      } catch (err) {
        console.error("Lỗi nạp meta-options:", err);
      }
    };
    fetchMetaOptions();
    return () => { isMounted = false; };
  }, [getHeaders]);

  // 2. Tự động tính toán các kỳ học trong từng năm dựa theo mô hình của ngành
  const semestersInYear = useMemo(() => {
    const config = {};
    const spy = Number(semestersPerYear) || 3;
    for (let y = 1; y <= 4; y++) {
      config[y] = [];
      for (let s = 1; s <= spy; s++) {
        config[y].push((y - 1) * spy + s);
      }
    }
    return config;
  }, [semestersPerYear]);

  // 3. Tải danh sách môn học theo bộ lọc
  const fetchCurriculum = useCallback(async () => {
    if (!selectedMajor || !selectedCohort) return;
    setLoading(true);
    try {
      const qSem = new URLSearchParams({
        major: selectedMajor,
        cohort: selectedCohort,
        className: "all", // [CT4] khung quản lý theo ngành + khóa, không lọc lớp
        semester: selectedSemester,
      }).toString();

      const res = await fetch(`${API_BASE}/curriculum?${qSem}`, { headers: getHeaders() });
      const d = await res.json();
      if (d.success) setCurriculumList(d.data || []);
    } catch (e) {
      console.error("Lỗi nạp CTĐT:", e);
    } finally {
      setLoading(false);
    }
  }, [selectedMajor, selectedCohort, selectedSemester, getHeaders]);

  useEffect(() => {
    fetchCurriculum();
  }, [fetchCurriculum]);

  const handleSelectSemester = (sem) => {
    setSelectedSemester(sem);
    const spy = Number(semestersPerYear) || 3;
    const calculatedYear = Math.ceil(sem / spy);
    setSelectedYearTab(calculatedYear);
  };

  // 4. Xử lý nạp file Excel kèm thông tin Ngành và Khóa chỉ định
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!selectedMajor || !selectedCohort) {
      showToast("Vui lòng chọn Ngành đào tạo và Khóa tuyển sinh trước khi nạp file!");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const data = new FormData();
    data.append("file", file);
    data.append("target_major", selectedMajor);
    data.append("target_cohort", selectedCohort);
    data.append("target_class", "all"); // [CT4] server nạp cho mọi lớp của khóa

    setUploading(true);
    try {
      const res = await fetch(`${API_BASE}/curriculum/upload-excel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("admin_token") || localStorage.getItem("token") || ""}` },
        body: data,
      });
      const resData = await res.json();
      if (resData.success) {
        showToast(resData.message || "Đã nạp thành công kế hoạch đào tạo từ Excel!");
        fetchCurriculum();
      } else {
        showToast("Lỗi: " + resData.message);
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // 5. Lưu thêm mới hoặc cập nhật học phần
  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const isEdit = !!editingItem;
      // [CT4] sửa theo nhóm: đổi môn này ở mọi lớp của khóa (dòng trên trang là dòng gộp)
      const url = isEdit ? `${API_BASE}/curriculum/subject/${editingItem.id}?scope=group` : `${API_BASE}/curriculum/subject`;
      const method = isEdit ? "PUT" : "POST";

      const payload = {
        ...formData,
        major_name: selectedMajor,
        cohort: selectedCohort,
        class_name: null, // [CT4] server thêm cho mọi lớp của khóa
        semester_index: selectedSemester,
        semester_name: `Học kỳ ${selectedSemester}`,
      };

      const res = await fetch(url, { method, headers: getHeaders(), body: JSON.stringify(payload) });
      const d = await res.json();
      if (d.success) {
        setShowModal(false);
        setEditingItem(null);
        if (d.message) showToast(d.message);
        fetchCurriculum();
      } else {
        showToast(d.message || "Không thể lưu môn học");
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  // 6. Xóa học phần
  const handleDelete = (...args) => runBusy("handleDelete", () => handleDeleteImpl(...args));

  const handleDeleteImpl = async (id, name, classCount = 1) => {
    const scopeText = classCount > 1 ? ` của cả ${classCount} lớp trong khóa` : "";
    if (!window.confirm(`Xác nhận xóa môn "${name}" khỏi Học kỳ ${selectedSemester}${scopeText}?`)) return;
    try {
      const res = await fetch(`${API_BASE}/curriculum/subject/${id}?scope=group`, { method: "DELETE", headers: getHeaders() });
      const d = await res.json();
      if (d.success) { showToast(d.message || "Đã xóa học phần!"); fetchCurriculum(); }
      else showToast(d.message || "Không thể xóa môn học");
    } catch (e) {
      showToast("Lỗi khi xóa môn học");
    }
  };

  const filteredList = curriculumList.filter(
    (item) =>
      item.subject_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.subject_code?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const semCredits = filteredList.reduce((acc, cur) => acc + (Number(cur.credits) || 0), 0);
  const mandatoryCount = filteredList.filter((m) => m.subject_type === "mandatory").length;
  const electiveCount = filteredList.filter((m) => m.subject_type === "elective").length;
  const activeCohorts = majorMap[selectedMajor]?.cohorts || [];

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="w-100 d-flex flex-column pb-5" style={{ color: "#1e293b" }}>
      <div className="panel d-flex flex-column gap-3">
        <div className="bar align-items-end">
          <label className="grow">
            <span className="form-label d-block mb-1">Ngành</span>
            <select
              value={selectedMajor}
              onChange={(e) => {
                const newMajor = e.target.value;
                setSelectedMajor(newMajor);
                const spy = Number(majorMap[newMajor]?.semestersPerYear) || 3;
                setSemestersPerYear(spy);
                setSelectedCohort(majorMap[newMajor]?.cohorts?.[0] || "");
                setSelectedYearTab(1);
                setSelectedSemester(1);
              }}
              className="form-select form-select-sm"
            >
              {majors.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
          <label style={{ flex: "0 1 170px" }}>
            <span className="form-label d-block mb-1">Khóa</span>
            <select
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value)}
              className="form-select form-select-sm"
            >
              {activeCohorts.length === 0 ? (
                <option value="">Chưa có khóa...</option>
              ) : (
                activeCohorts.map((c) => (
                  <option key={c} value={c}>
                    {cohortLabel(c)}
                  </option>
                ))
              )}
            </select>
          </label>
          <div className="d-flex flex-wrap gap-2">
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".xlsx, .xls" className="d-none" />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="btn btn-sm btn-outline-success rounded-pill px-3 py-2 fw-bold d-flex align-items-center gap-1.5 shadow-2xs"
              style={{ fontSize: "12px" }}
            >
              {uploading ? (
                <>
                  <span className="spinner-border spinner-border-sm"></span>
                  <span>Đang nạp file...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-file-earmark-arrow-up"></i>
                  <span>Nhập Excel</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                setEditingItem(null);
                setFormData({
                  subject_code: "",
                  subject_name: "",
                  credits_structure: "3(3,0,0)",
                  credits: 3,
                  subject_type: "mandatory",
                  prerequisite: "",
                });
                setShowModal(true);
              }}
              className="btn btn-sm btn-primary rounded-pill px-3.5 py-2 fw-bold text-white border-0 shadow-xs d-flex align-items-center gap-1.5"
              style={{ fontSize: "12px", background: "#185bf0" }}
            >
              <i className="bi bi-plus-lg"></i>
              <span>Thêm môn</span>
            </button>
          </div>
        </div>

        <div className="bar">
          <div className="pills" role="group" aria-label="Chọn năm">
            {[1, 2, 3, 4].map((y) => (
              <button
                key={y}
                type="button"
                className="pill"
                aria-pressed={selectedYearTab === y}
                onClick={() => {
                  setSelectedYearTab(y);
                  if (semestersInYear[y] && semestersInYear[y].length > 0) {
                    handleSelectSemester(semestersInYear[y][0]);
                  }
                }}
              >
                Năm {y}
              </button>
            ))}
          </div>
          <div className="pills" role="group" aria-label="Chọn học kỳ">
            {semestersInYear[selectedYearTab]?.map((sem) => (
              <button key={sem} type="button" className="pill" aria-pressed={selectedSemester === sem} onClick={() => handleSelectSemester(sem)}>
                Học kỳ {sem}
              </button>
            ))}
          </div>
        </div>

        <div className="bar">
          <span className="grow" style={{ fontSize: "14px" }}>
            <b>{filteredList.length} môn, {semCredits} tín chỉ</b>
            {electiveCount > 0 && <span className="text-secondary"> ({mandatoryCount} bắt buộc, {electiveCount} tự chọn)</span>}
          </span>
          <div style={{ flex: "0 1 280px" }}>
            <SearchBox value={searchTerm} onChange={setSearchTerm} placeholder="Tìm mã hoặc tên môn" />
          </div>
        </div>

        <div className="table-responsive" style={{ minHeight: "260px" }}>
          <table className="table table-cards align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Môn học</th>
                <th>Tín chỉ</th>
                <th>Loại</th>
                <th>Môn học trước</th>
                <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "13px" }}>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-5 text-muted">
                    <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                    Đang nạp dữ liệu chương trình học...
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-5 text-muted">
                    <i className="bi bi-inbox fs-2 d-block text-secondary opacity-50 mb-1"></i>
                    Chưa có học phần nào cho <b>Học kỳ {selectedSemester}</b> của <b>{cohortLabel(selectedCohort)}</b>.<br />
                    Bấm <b>Nhập Excel</b> hoặc <b>Thêm môn</b> để bắt đầu.
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => (
                  <tr key={item.id}>
                    <td className="td-main">
                      <span className="cell-title">{item.subject_name}</span>
                      <span className="cell-sub">
                        {item.subject_code}
                        {/* [CT3] môn chung của nhiều lớp trong khóa */}
                        {item.class_count > 1 && `, ${item.class_count} lớp`}
                      </span>
                    </td>
                    <td data-label="Tín chỉ" title="Tổng tín chỉ (lý thuyết, thực hành, bài tập lớn)">
                      {item.credits_structure || `${item.credits}(${item.credits},0,0)`}
                    </td>
                    <td>
                      <span className={`badge rounded-pill ${item.subject_type === "elective" ? "bg-warning-subtle text-amber-900" : "bg-primary-subtle text-primary-emphasis"}`}>
                        {item.subject_type === "elective" ? "Tự chọn" : "Bắt buộc"}
                      </span>
                    </td>
                    <td data-label="Học trước" className={item.prerequisite ? "" : "td-empty"}>
                      {item.prerequisite || <span className="text-secondary">Không có</span>}
                    </td>
                    <td className="td-act">
                      {/* [CT4] sửa/xóa áp dụng cho mọi lớp của khóa (server ?scope=group) */}
                      <div className="d-flex align-items-center justify-content-end gap-1.5">
                        <button
                          onClick={() => {
                            setEditingItem(item);
                            setFormData({
                              subject_code: item.subject_code || "",
                              subject_name: item.subject_name || "",
                              credits_structure: item.credits_structure || "3(3,0,0)",
                              credits: item.credits || 3,
                              subject_type: item.subject_type || "mandatory",
                              prerequisite: item.prerequisite || "",
                            });
                            setShowModal(true);
                          }}
                          className="btn btn-sm btn-light rounded-circle border p-0 d-inline-flex align-items-center justify-content-center"
                          style={{ width: "30px", height: "30px" }}
                          aria-label={`Sửa môn ${item.subject_name}`}
                          title={item.class_count > 1 ? `Chỉnh sửa (áp dụng cho ${item.class_count} lớp)` : "Chỉnh sửa"}
                        >
                          <i className="bi bi-pencil-fill text-primary" style={{ fontSize: "12px" }}></i>
                        </button>
                        <button
                          onClick={() => handleDelete(item.id, item.subject_name, item.class_count)} disabled={isBusy("handleDelete")}
                          className="btn btn-sm btn-light rounded-circle border p-0 d-inline-flex align-items-center justify-content-center"
                          style={{ width: "30px", height: "30px" }}
                          aria-label={`Xóa môn ${item.subject_name}`}
                          title={item.class_count > 1 ? `Xóa (áp dụng cho ${item.class_count} lớp)` : "Xóa"}
                        >
                          <i className="bi bi-trash3-fill text-danger" style={{ fontSize: "12px" }}></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. MODAL THÊM / SỬA HỌC PHẦN */}
      {showModal && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1065 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "440px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2">
                <h6 className="fw-bold mb-0 text-dark">
                  {editingItem ? "Sửa môn" : `Thêm môn vào học kỳ ${selectedSemester}`}
                  <small className="d-block text-muted fw-normal mt-1" style={{ fontSize: "12px" }}>
                    {editingItem && editingItem.class_count > 1
                      ? `Áp dụng cho ${editingItem.class_count} lớp của ${cohortLabel(selectedCohort)}`
                      : `Áp dụng cho mọi lớp của ${cohortLabel(selectedCohort)}`}
                  </small>
                </h6>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-sm btn-light rounded-circle p-0" style={{ width: "28px", height: "28px" }}>
                  <i className="bi bi-x-lg"></i>
                </button>
              </div>

              <form onSubmit={handleSave}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-2.5">
                  <div className="row g-2">
                    <div className="col-5">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Mã môn *</label>
                      <input
                        type="text"
                        required
                        placeholder="VD: TT052"
                        value={formData.subject_code}
                        onChange={(e) => setFormData({ ...formData, subject_code: e.target.value })}
                        className="form-control form-control-sm rounded-3 fw-bold font-monospace text-primary"
                      />
                    </div>
                    <div className="col-7">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Tên môn *</label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Tin học"
                        value={formData.subject_name}
                        onChange={(e) => setFormData({ ...formData, subject_name: e.target.value })}
                        className="form-control form-control-sm rounded-3 fw-bold"
                      />
                    </div>
                  </div>

                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Chia tín chỉ</label>
                      <input
                        type="text"
                        value={formData.credits_structure}
                        onChange={(e) => setFormData({ ...formData, credits_structure: e.target.value })}
                        className="form-control form-control-sm rounded-3 font-monospace"
                        placeholder="VD: 3(2,1,0)"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Số tín chỉ *</label>
                      <input
                        type="number"
                        min="1"
                        max="15"
                        value={formData.credits}
                        onChange={(e) => setFormData({ ...formData, credits: Number(e.target.value) })}
                        className="form-control form-control-sm rounded-3 fw-bold"
                      />
                    </div>
                  </div>

                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Loại môn</label>
                      <select
                        value={formData.subject_type}
                        onChange={(e) => setFormData({ ...formData, subject_type: e.target.value })}
                        className="form-select form-select-sm rounded-3 fw-semibold"
                      >
                        <option value="mandatory">Bắt buộc</option>
                        <option value="elective">Tự chọn</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Môn học trước</label>
                      <input
                        type="text"
                        placeholder="VD: TT052(a)"
                        value={formData.prerequisite}
                        onChange={(e) => setFormData({ ...formData, prerequisite: e.target.value })}
                        className="form-control form-control-sm rounded-3 font-monospace"
                      />
                    </div>
                  </div>
                </div>

                <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
                  <button type="button" onClick={() => setShowModal(false)} className="btn btn-light rounded-pill px-3 py-1.5 small border">
                    Hủy
                  </button>
                  <button type="submit" className="btn btn-primary rounded-pill px-3.5 py-1.5 small border-0 text-white" style={{ background: "#185bf0" }}>
                    Lưu môn
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default ManageCurriculum;