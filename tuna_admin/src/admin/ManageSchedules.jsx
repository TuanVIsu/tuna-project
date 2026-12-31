// src/admin/ManageSchedules.jsx
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useBusy } from "./useBusy";
import { AdminToast, useAdminToast } from "./components/AdminToast";
import { cohortLabel, currentTermOf } from "./cohort";
import { ClassPicker } from "./components/ClassPicker"; // [LC1]
import { CancelSessionModal } from "./components/CancelSessionModal"; // [NGHI1]

const API_BASE = import.meta.env.VITE_API_URL || "https://tuna-project.onrender.com/api";

// "2026-11-02" -> "02/11/2026"
const viDate = (d) => String(d || "").slice(0, 10).split("-").reverse().join("/");

export const ManageSchedules = () => {
  // Thông báo dạng toast (thay cho window.alert chặn màn hình)
  const { toast, showToast, hideToast } = useAdminToast();
  // [F2] Khóa nút khi đang gọi API, chặn gửi trùng
  const { run: runBusy, isBusy } = useBusy();
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // Danh mục lấy 100% từ bảng faculty_majors
  const [majorMap, setMajorMap] = useState({});
  const [majors, setMajors] = useState([]);
  const [classes, setClasses] = useState([]);
  // [SC5] Năm nhập học của từng khóa ("24" -> 2024) để mở đúng kỳ đang học
  const [cohortYears, setCohortYears] = useState({});

  // Bộ lọc dữ liệu
  const [filterMajor, setFilterMajor] = useState("");
  const [filterCohort, setFilterCohort] = useState("");
  const [filterClass, setFilterClass] = useState("all");
  const [filterYear, setFilterYear] = useState("1");
  const [filterSemester, setFilterSemester] = useState("1");
  const [filterType, setFilterType] = useState("all");


  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null); // [NGHI1] { item, mode: "cancel" | "makeup" }

  const [curriculumSubjects, setCurriculumSubjects] = useState([]);
  const [loadingCurriculum, setLoadingCurriculum] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(8); // [UI-SC6] chọn số dòng/trang như trang Người dùng

  const getTodayStr = () => new Date().toISOString().split("T")[0];

  const getCalculatedSemesterIndex = (year, sem) => {
    const spy = Number(majorMap[filterMajor]?.semestersPerYear) || 3;
    return (Number(year) - 1) * spy + Number(sem);
  };

  const [formData, setFormData] = useState({
    facultyMajor: "",
    cohort: "",
    className: "",
    academicYear: 1,
    semester: 1,
    semesterIndex: 1,
    curriculumPlanId: null,
    subjectCode: "",
    subjectName: "",
    credits: 3,
    creditsStructure: "3(3,0,0)",
    scheduleType: "study",
    specificDate: getTodayStr(),
    startPeriod: 1,
    endPeriod: 3,
    room: "C201",
    teacherName: "",
    note: "",
    sharedClasses: [],
  });

  const getHeaders = useCallback(() => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("admin_token") || localStorage.getItem("token") || ""}`,
  }), []);

  // [SC5] Chọn khóa + tự nhảy tới năm/kỳ khóa đó đang học (vẫn đổi tay được sau đó)
  const applyCohort = (cohort, majorInfo, cYears) => {
    setFilterCohort(cohort);
    setFilterClass("all"); // [SC6] đổi ngành/khóa thì lớp cũ không còn thuộc bộ lọc
    if (!cohort) return;
    const key = String(cohort).replace(/\D/g, "").slice(-2);
    const t = currentTermOf(cohort, cYears?.[key], majorInfo?.semestersPerYear || 3);
    setFilterYear(String(t.year));
    setFilterSemester(String(t.semester));
  };

  // 1. Nạp danh mục Ngành & Khóa chuẩn xác từ faculty_majors
  useEffect(() => {
    let isMounted = true;
    const fetchMetaOptions = async () => {
      try {
        const res = await fetch(`${API_BASE}/schedules/admin/meta-options`, { headers: getHeaders() });
        const d = await res.json();
        if (isMounted && d.success && d.data) {
          const mMap = d.data.majorMap || {};
          const mList = d.data.majors || [];
          setMajorMap(mMap);
          setMajors(mList);
          // [SC6] lớp kèm ngành + khóa (server cũ chỉ trả tên lớp -> vẫn chạy, không lọc được)
          setClasses(d.data.classInfo || (d.data.classes || []).map((c) => ({ className: c })));
          const cYears = d.data.cohortYears || {};
          setCohortYears(cYears);

          if (mList.length > 0) {
            const firstMajor = mList[0].majorName;
            setFilterMajor(firstMajor);
            const availableCohorts = mMap[firstMajor]?.cohorts || [];
            applyCohort(availableCohorts[0] || "", mMap[firstMajor], cYears);
          }
        }
      } catch (e) {
        console.error("Lỗi nạp danh mục:", e);
      }
    };
    fetchMetaOptions();
    return () => { isMounted = false; };
  }, [getHeaders]);

  // Danh sách khóa hợp lệ của ngành đang chọn
  const activeCohorts = useMemo(() => {
    return majorMap[filterMajor]?.cohorts || [];
  }, [majorMap, filterMajor]);

  // Khi đổi ngành, tự động chuyển về khóa đầu tiên của ngành đó
  const handleMajorChange = (newMajor) => {
    setFilterMajor(newMajor);
    const cohortsOfMajor = majorMap[newMajor]?.cohorts || [];
    applyCohort(cohortsOfMajor[0] || "", majorMap[newMajor], cohortYears);
  };

  // 2. Tải thời khóa biểu
  const fetchSchedules = useCallback(async () => {
    if (!filterMajor || !filterCohort) return;
    setLoading(true);
    try {
      const q = new URLSearchParams({
        major: filterMajor,
        cohort: filterCohort,
        className: filterClass,
        year: filterYear,
        semester: filterSemester,
        type: filterType,
      }).toString();

      const res = await fetch(`${API_BASE}/schedules/admin/list?${q}`, { headers: getHeaders() });
      const d = await res.json();
      if (d.success) setSchedules(d.data || []);
    } catch (e) {
      console.error("Lỗi tải TKB:", e);
    } finally {
      setLoading(false);
    }
  }, [filterMajor, filterCohort, filterClass, filterYear, filterSemester, filterType, getHeaders]);

  useEffect(() => {
    fetchSchedules();
    setCurrentPage(1);
  }, [fetchSchedules]);

  // 3. Nạp môn từ Khung CTĐT theo kỳ để xếp lịch
  const loadCurriculumSubjects = async (semIdx) => {
    if (!filterMajor || !semIdx) return;
    setLoadingCurriculum(true);
    try {
      const res = await fetch(
        `${API_BASE}/schedules/available-subjects?major=${encodeURIComponent(filterMajor)}&cohort=${encodeURIComponent(filterCohort)}&semesterIndex=${semIdx}`,
        { headers: getHeaders() }
      );
      const d = await res.json();
      if (d.success && d.data && d.data.length > 0) {
        setCurriculumSubjects(d.data);
        const first = d.data[0];
        setSelectedPlanId(first.curriculum_plan_id);
        setFormData((prev) => ({
          ...prev,
          curriculumPlanId: first.curriculum_plan_id,
          subjectCode: first.subject_code,
          subjectName: first.subject_name,
          credits: first.credits,
          creditsStructure: first.credits_structure || "3(3,0,0)",
        }));
      } else {
        setCurriculumSubjects([]);
        setSelectedPlanId("");
      }
    } catch (e) {
      setCurriculumSubjects([]);
    } finally {
      setLoadingCurriculum(false);
    }
  };

  const handleOpenScheduleModal = () => {
    setEditingItem(null);

    const semIndex = getCalculatedSemesterIndex(filterYear, filterSemester);

    setFormData({
      facultyMajor: filterMajor,
      cohort: filterCohort,
      className: filterClass !== "all" ? filterClass : "",
      academicYear: Number(filterYear),
      semester: Number(filterSemester),
      semesterIndex: semIndex,
      curriculumPlanId: null,
      subjectCode: "",
      subjectName: "",
      credits: 3,
      creditsStructure: "3(3,0,0)",
      scheduleType: "study",
      specificDate: getTodayStr(),
      startPeriod: 1,
      endPeriod: 3,
      room: "C201",
      teacherName: "",
      note: "",
      sharedClasses: [],
    });

    setShowScheduleModal(true);
    loadCurriculumSubjects(semIndex);
  };

  // [S1] Mở hộp thoại ở chế độ SỬA với dữ liệu của dòng đang chọn (môn học giữ nguyên theo Khung CTĐT)
  const handleOpenEditModal = (item) => {
    setEditingItem(item);
    setFormData((prev) => ({
      ...prev,
      facultyMajor: filterMajor,
      cohort: filterCohort,
      className: item.className || "",
      curriculumPlanId: item.curriculumPlanId,
      subjectCode: item.subjectCode || "",
      subjectName: item.subjectName || "",
      credits: item.credits,
      scheduleType: item.scheduleType || "study",
      specificDate: item.specificDate || getTodayStr(),
      startPeriod: Number(item.startPeriod) || 1,
      endPeriod: Number(item.endPeriod) || 1,
      room: item.room || "",
      teacherName: item.teacherName === "Giảng viên" ? "" : item.teacherName || "",
      note: item.note || "",
      sharedClasses: item.sharedClasses || [],
      applyShared: false,
    }));
    setShowScheduleModal(true);
  };

  const handleSelectCurriculumSubject = (e) => {
    const planId = e.target.value;
    setSelectedPlanId(planId);
    const sub = curriculumSubjects.find((s) => String(s.curriculum_plan_id) === String(planId));
    if (sub) {
      setFormData((prev) => ({
        ...prev,
        curriculumPlanId: sub.curriculum_plan_id,
        subjectCode: sub.subject_code,
        subjectName: sub.subject_name,
        credits: sub.credits,
        creditsStructure: sub.credits_structure || "3(3,0,0)",
      }));
    }
  };

  const handleFileUpload = async (e, isOverwrite = false) => {
    const file = e.target.files ? e.target.files[0] : (fileInputRef.current ? fileInputRef.current.files[0] : null);
    if (!file) return;

    if (!filterMajor || !filterCohort) {
      showToast("Vui lòng chọn Ngành và Khóa tuyển sinh hợp lệ trước khi nạp file!");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const data = new FormData();
    data.append("file", file);
    data.append("targetMajor", filterMajor);
    data.append("targetCohort", filterCohort);
    data.append("targetClass", filterClass);
    if (isOverwrite) data.append("isOverwrite", "true");

    setUploading(true);
    try {
      const res = await fetch(`${API_BASE}/schedules/admin/upload-excel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("admin_token") || localStorage.getItem("token") || ""}` },
        body: data,
      });

      const resData = await res.json();

      if (res.status === 409 && resData.requireConfirmation) {
        setUploading(false);
        const userConfirmed = window.confirm(resData.message);
        if (userConfirmed) {
          return handleFileUpload({ target: { files: [file] } }, true);
        } else {
          if (fileInputRef.current) fileInputRef.current.value = "";
          return;
        }
      }

      if (resData.success) {
        showToast("✅ " + resData.message);
        fetchSchedules();
      } else {
        showToast("Lỗi: " + resData.message);
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    } finally {
      setUploading(false);
      if (!isOverwrite && fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (Number(formData.startPeriod) > Number(formData.endPeriod)) {
      showToast("Tiết bắt đầu phải nhỏ hơn hoặc bằng tiết kết thúc!");
      return;
    }
    runBusy("handleSubmit", handleSubmitImpl);
  };

  const handleSubmitImpl = async () => {
    try {
      const isEdit = !!editingItem;
      const url = isEdit ? `${API_BASE}/schedules/admin/${editingItem.id}` : `${API_BASE}/schedules/admin/create`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: getHeaders(),
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (data.success) {
        showToast("✅ " + data.message);
        setShowScheduleModal(false);
        fetchSchedules();
      } else {
        showToast("Lỗi: " + data.message);
      }
    } catch (err) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  const handleDelete = (...args) => runBusy("handleDelete", () => handleDeleteImpl(...args));


  const handleDeleteImpl = async (item) => {
    const others = item.sharedClasses || [];
    if (!window.confirm(others.length
      ? `Buổi "${item.subjectName}" có ${others.length + 1} lớp học chung (${[item.className || "chung khóa", ...others].join(", ")}). Xóa buổi này cho TẤT CẢ các lớp?\n\nNếu chỉ muốn bỏ một lớp, hãy bấm Sửa rồi gỡ lớp đó.`
      : `Xác nhận xóa tiết học môn "${item.subjectName}"?`)) return;
    try {
      const res = await fetch(`${API_BASE}/schedules/admin/${item.id}`, { method: "DELETE", headers: getHeaders() });
      const d = await res.json().catch(() => ({}));
      if (d.success) {
        showToast("✅ " + d.message); // [S6] báo kết quả xóa
        fetchSchedules();
      } else {
        showToast("Lỗi: " + (d.message || "Không xóa được lịch, thử lại sau."));
        if (res.status === 404) fetchSchedules();
      }
    } catch (e) {
      showToast("Lỗi kết nối máy chủ");
    }
  };

  // [NGHI1] Báo nghỉ / xếp buổi bù. Trả về câu lỗi để hộp thoại hiện, null khi thành công.
  const submitCancel = (body) => runBusy("cancel", async () => {
    const { item, mode } = cancelTarget;
    try {
      const res = await fetch(`${API_BASE}/schedules/admin/${item.id}/${mode}`, { method: "POST", headers: getHeaders(), body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!d.success) return d.message || "Chưa lưu được, vui lòng thử lại!";
      setCancelTarget(null);
      showToast("✅ " + d.message);
      fetchSchedules();
      return null;
    } catch {
      return "Lỗi kết nối máy chủ";
    }
  });

  const handleReopen = (item) => runBusy("cancel", async () => {
    const makeupNote = item.makeup ? `\n\nBuổi học bù ngày ${viDate(item.makeup.specificDate)} sẽ bị gỡ.` : "";
    if (!window.confirm(`Mở lại buổi "${item.subjectName}" ngày ${viDate(item.specificDate)}? Sinh viên sẽ nhận tin "Vẫn học như cũ".${makeupNote}`)) return;
    const send = async (force) => {
      const res = await fetch(`${API_BASE}/schedules/admin/${item.id}/cancel${force ? "?force=1" : ""}`, { method: "DELETE", headers: getHeaders() });
      return res.json().catch(() => ({}));
    };
    try {
      let d = await send(false);
      if (d.requireConfirmation) {
        if (!window.confirm(`${d.message}\n\nVẫn mở lại buổi học này?`)) return;
        d = await send(true);
      }
      showToast(d.success ? "✅ " + d.message : "Lỗi: " + (d.message || "Không mở lại được, thử lại sau."));
      fetchSchedules();
    } catch {
      showToast("Lỗi kết nối máy chủ");
    }
  });

  // [SC6] Ô Lớp chỉ hiện lớp thuộc ngành + khóa đang chọn (trước đây hiện mọi lớp của trường, vd ANM2611 khi đang xem HTTT K23)
  const classOptions = useMemo(() => {
    const key = String(filterCohort || "").replace(/\D/g, "").slice(-2);
    const list = classes.filter((c) => !c.major || (c.major === filterMajor && (!key || c.cohortKey === key)));
    return [...new Set(list.map((c) => c.className))];
  }, [classes, filterMajor, filterCohort]);
  const showClassCol = filterClass === "all";
  const colCount = showClassCol ? 6 : 5;

  const totalPages = Math.ceil(schedules.length / itemsPerPage) || 1;
  const paginatedData = schedules.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // [S2] Sau khi xóa làm giảm số trang thì lùi về trang cuối còn dữ liệu
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  return (
    <>
      <AdminToast toast={toast} onClose={hideToast} />
    <div className="d-flex flex-column gap-3 w-100" style={{ color: "#1e293b" }}>
      {/* 1. KHỐI BỘ LỌC ĐỒNG BỘ */}
      <div className="panel d-flex flex-column gap-3">
        {/* Hàng bộ lọc */}
        <div className="row g-2.5">
          <div className="col-12 col-md-4">
            <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Ngành</label>
            <select
              value={filterMajor}
              onChange={(e) => handleMajorChange(e.target.value)}
              className="form-select form-select-sm rounded-3 bg-white shadow-none fw-semibold"
              style={{ fontSize: "13px", borderColor: "#e2e8f0" }}
            >
              {majors.map((m) => (
                <option key={m.majorCode} value={m.majorName}>
                  {m.majorName}
                </option>
              ))}
            </select>
          </div>

          {/* Khóa tuyển sinh: CHỈ HIỆN CÁC KHÓA ĐÃ TẠO TRONG QUẢN LÝ NGÀNH */}
          <div className="col-6 col-md-2">
            <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>
              Khóa
            </label>
            <select
              value={filterCohort}
              onChange={(e) => applyCohort(e.target.value, majorMap[filterMajor], cohortYears)}
              className="form-select form-select-sm rounded-3 bg-white shadow-none fw-semibold text-primary"
              style={{ fontSize: "13px", borderColor: "#e2e8f0" }}
            >
              {activeCohorts.length === 0 ? (
                <option value="">Chưa gán khóa</option>
              ) : (
                activeCohorts.map((c) => (
                  <option key={c} value={c}>{cohortLabel(c)}</option>
                ))
              )}
            </select>
          </div>

          <div className="col-6 col-md-2">
            <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Lớp</label>
            <select
              value={filterClass}
              onChange={(e) => { setFilterClass(e.target.value); setCurrentPage(1); }}
              className="form-select form-select-sm rounded-3 bg-white shadow-none fw-semibold"
              style={{ fontSize: "13px", borderColor: "#e2e8f0" }}
            >
              <option value="all">Tất cả lớp</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>{cls}</option>
              ))}
            </select>
          </div>

          <div className="col-6 col-md-2">
            <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Năm</label>
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="form-select form-select-sm rounded-3 bg-white shadow-none fw-semibold"
              style={{ fontSize: "13px", borderColor: "#e2e8f0" }}
            >
              <option value="1">Năm 1</option>
              <option value="2">Năm 2</option>
              <option value="3">Năm 3</option>
              <option value="4">Năm 4</option>
            </select>
          </div>

          <div className="col-6 col-md-2">
            <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Học kỳ</label>
            <select
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              className="form-select form-select-sm rounded-3 bg-white shadow-none fw-semibold"
              style={{ fontSize: "13px", borderColor: "#e2e8f0" }}
            >
              <option value="1">Kỳ 1</option>
              <option value="2">Kỳ 2</option>
              <option value="3">Kỳ 3</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. BẢNG THỜI KHÓA BIỂU */}
      <div className="panel">
        <div className="bar mb-3">
          {/* [R5] Lọc theo loại lịch */}
          <div className="pills" role="group" aria-label="Lọc theo loại lịch">
            {[
              ["all", "Tất cả"],
              ["study", "Lý thuyết"],
              ["practice", "Thực hành"],
              ["exam", "Lịch thi"],
            ].map(([value, label]) => (
              <button key={value} type="button" className="pill" aria-pressed={filterType === value} onClick={() => { setFilterType(value); setCurrentPage(1); }}>
                {label}
              </button>
            ))}
          </div>
          <span className="cell-sub grow">{schedules.length} buổi</span>
          <div className="d-flex align-items-center gap-2">
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".xlsx, .xls" className="d-none" />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || activeCohorts.length === 0}
              className="btn btn-sm btn-outline-success rounded-pill px-3 py-2 fw-bold d-flex align-items-center gap-1.5 shadow-2xs"
              style={{ fontSize: "12px" }}
            >
              {uploading ? "Đang nạp file..." : "Nhập Excel"}
            </button>

            <button
              onClick={handleOpenScheduleModal}
              disabled={activeCohorts.length === 0}
              className="btn btn-primary rounded-pill px-3.5 py-2 fw-bold shadow-xs d-flex align-items-center gap-1.5 border-0 text-white cursor-pointer"
              style={{ fontSize: "13px", background: "#185bf0" }}
            >
              <i className="bi bi-plus-lg"></i>
              <span>Thêm lịch</span>
            </button>
          </div>
        </div>

        <div className="table-responsive" style={{ minHeight: "260px" }}>
          <table className="table table-hover table-cards align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Môn học</th>
                <th>Thời gian</th>
                <th>Phòng</th>
                {showClassCol && <th>Lớp</th>}
                <th>Giảng viên</th>
                <th className="th-act"><span className="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody style={{ fontSize: "13px" }}>
              {loading ? (
                <tr><td colSpan={colCount} className="text-center py-5 text-muted" role="status"><span className="spinner-border spinner-border-sm text-primary me-2" aria-hidden="true"></span>Đang nạp dữ liệu...</td></tr>
              ) : activeCohorts.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="text-center py-5 fw-semibold" style={{ color: "#92400e" }}>
                    <i className="bi bi-exclamation-triangle fs-2 d-block text-warning mb-1" aria-hidden="true"></i>
                    Ngành "{filterMajor}" chưa có khóa tuyển sinh nào trong mục Ngành đào tạo. Hãy thêm khóa trước.
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="text-center py-5 text-muted">
                    <i className="bi bi-calendar-x fs-2 d-block text-secondary opacity-50 mb-1" aria-hidden="true"></i>
                    Chưa có lịch cho tiêu chí này. Bấm <b>Nhập Excel</b> hoặc <b>Thêm lịch</b>.
                  </td>
                </tr>
              ) : (
                paginatedData.map((item) => {
                  return (
                    <tr
                      key={item.id}
                      onClick={item.cancelled ? undefined : () => handleOpenEditModal(item)}
                      style={{ cursor: item.cancelled ? "default" : "pointer" }}
                      title={item.cancelled ? "Buổi đang báo nghỉ, mở lại buổi học để sửa" : "Bấm để sửa ngày, tiết, phòng, giảng viên"}
                    >
                      <td className="td-main">
                        <span className={`cell-title ${item.cancelled ? "text-decoration-line-through text-secondary" : ""}`}>{item.subjectName}</span>
                        <span className="cell-sub">
                          {item.subjectCode}
                          <span
                            className={`badge rounded-pill ms-2 ${
                              item.scheduleType === "exam"
                                ? "bg-danger-subtle text-danger-emphasis"
                                : item.scheduleType === "practice"
                                ? "bg-success-subtle text-success-emphasis"
                                : "bg-primary-subtle text-primary-emphasis"
                            }`}
                          >
                            {item.scheduleType === "exam" ? "Thi" : item.scheduleType === "practice" ? "Thực hành" : "Lý thuyết"}
                          </span>
                          {item.cancelled && <span className="badge rounded-pill ms-1 text-bg-danger" title={`Báo nghỉ lúc ${item.cancelledAt}${item.cancelledBy ? ` bởi ${item.cancelledBy}` : ""}`}>Nghỉ</span>}
                          {item.makeupFor && <span className="badge rounded-pill ms-1 bg-info-subtle text-info-emphasis" title={`Học bù cho buổi nghỉ ngày ${viDate(item.makeupFor)}`}>Học bù</span>}
                        </span>
                        {item.cancelled && (
                          <span className="cell-sub" style={{ maxWidth: "300px" }}>
                            Lý do: {item.cancelReason}. {item.makeup
                              ? `Học bù: ${viDate(item.makeup.specificDate)}, tiết ${item.makeup.startPeriod} - ${item.makeup.endPeriod}, phòng ${item.makeup.room}${item.makeup.cancelled ? " (buổi bù cũng đã nghỉ)" : ""}`
                              : "Chưa có lịch bù"}
                          </span>
                        )}
                      </td>
                      <td className="td-full">
                        <span className="fw-semibold">{Number(item.dayOfWeek) === 8 ? "Chủ nhật" : `Thứ ${item.dayOfWeek}`}, {viDate(item.specificDate)}</span>
                        <span className="cell-sub">Tiết {item.startPeriod} - {item.endPeriod}</span>
                        {!showClassCol && item.sharedClasses?.length > 0 && (
                          <span className="cell-sub">Học chung: {[item.className, ...item.sharedClasses].filter((c) => c && c !== filterClass).join(", ")}</span>
                        )}
                      </td>
                      <td>{item.room}</td>
                      {showClassCol && (
                        <td title={item.className ? undefined : "Lịch chung cho mọi lớp của ngành và khóa"}>{item.className || "Chung khóa"}
                          {item.sharedClasses?.length > 0 && <span className="cell-sub">Học cùng: {item.sharedClasses.join(", ")}</span>}
                        </td>
                      )}
                      <td className="text-secondary">{item.teacherName}</td>
                      <td className="td-act">
                        <div className="d-inline-flex gap-1 align-items-center">
                          {!item.cancelled && !item.isPast && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); setCancelTarget({ item, mode: "cancel" }); }} aria-label={`Báo nghỉ buổi ${item.subjectName} ngày ${viDate(item.specificDate)}`} className="btn btn-sm btn-light border rounded-pill px-2 fw-semibold text-danger-emphasis" style={{ height: "30px", fontSize: "12px" }}>
                              Báo nghỉ
                            </button>
                          )}
                          {item.cancelled && !item.makeup && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); setCancelTarget({ item, mode: "makeup" }); }} aria-label={`Xếp lịch bù cho ${item.subjectName}`} className="btn btn-sm btn-light border rounded-pill px-2 fw-semibold text-primary" style={{ height: "30px", fontSize: "12px" }}>
                              Xếp lịch bù
                            </button>
                          )}
                          {item.cancelled && !item.isPast && (
                            <button type="button" onClick={(e) => { e.stopPropagation(); handleReopen(item); }} disabled={isBusy("cancel")} aria-label={`Mở lại buổi ${item.subjectName}`} className="btn btn-sm btn-light border rounded-pill px-2 fw-semibold text-secondary-emphasis" style={{ height: "30px", fontSize: "12px" }}>
                              Mở lại
                            </button>
                          )}
                          {!item.cancelled && <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleOpenEditModal(item); }}
                            aria-label={`Sửa lịch môn ${item.subjectName}`}
                            title="Sửa lịch"
                            className="btn btn-sm btn-light rounded-circle border text-primary p-0"
                            style={{ width: "30px", height: "30px" }}
                          >
                            <i className="bi bi-pencil-fill" aria-hidden="true"></i>
                          </button>}
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleDelete(item); }}
                            disabled={isBusy("handleDelete")}
                            aria-label={`Xóa lịch môn ${item.subjectName}`}
                            title="Xóa lịch"
                            className="btn btn-sm btn-light rounded-circle border text-danger p-0"
                            style={{ width: "30px", height: "30px" }}
                          >
                            <i className="bi bi-trash3-fill" aria-hidden="true"></i>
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

        {/* [UI-SC6] Chuyển trang giống trang Người dùng: chọn số dòng + « ‹ trang/tổng › » (trước đây dãy nút số dài tới 22 nút) */}
        {!loading && (
          <div className="d-flex flex-wrap justify-content-between align-items-center pt-3 mt-2 border-top gap-2" style={{ borderColor: "#f1f5f9" }}>
            <div className="d-flex align-items-center gap-2">
              <small className="text-muted fw-bold">Hiển thị:</small>
              <select
                value={itemsPerPage}
                onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="form-select form-select-sm fw-bold border rounded-2 py-0 px-2 cursor-pointer shadow-none"
                style={{ width: "65px", height: "28px", fontSize: "12px", borderColor: "#e2e8f0" }}
                aria-label="Số dòng mỗi trang"
              >
                {[5, 8, 15, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <small className="text-muted" style={{ fontSize: "12px" }}>
                (Dòng <b>{schedules.length ? (currentPage - 1) * itemsPerPage + 1 : 0}</b> - <b>{Math.min(currentPage * itemsPerPage, schedules.length)}</b> / <b>{schedules.length}</b> lịch)
              </small>
            </div>

            <nav aria-label="Chuyển trang thời khóa biểu" className="d-flex align-items-center gap-1 ms-auto">
              <button type="button" aria-label="Trang đầu" className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === 1} onClick={() => setCurrentPage(1)}>
                <i className="bi bi-chevron-double-left small"></i>
              </button>
              <button type="button" aria-label="Trang trước" className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>
                <i className="bi bi-chevron-left small"></i>
              </button>
              <span className="small fw-bold px-2 text-secondary" style={{ fontSize: "12px" }}>{currentPage} / {totalPages}</span>
              <button type="button" aria-label="Trang sau" className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>
                <i className="bi bi-chevron-right small"></i>
              </button>
              <button type="button" aria-label="Trang cuối" className="btn btn-sm btn-light border px-2 py-1 rounded-2 shadow-none cursor-pointer" disabled={currentPage === totalPages} onClick={() => setCurrentPage(totalPages)}>
                <i className="bi bi-chevron-double-right small"></i>
              </button>
            </nav>
          </div>
        )}
      </div>

      {cancelTarget && (
        <CancelSessionModal key={`${cancelTarget.mode}-${cancelTarget.item.id}`} item={cancelTarget.item} mode={cancelTarget.mode} busy={isBusy("cancel")} onClose={() => setCancelTarget(null)} onSubmit={submitCancel} />
      )}

      {/* 3. MODAL XẾP LỊCH: ĐỒNG BỘ MÔN VỚI KHUNG CTĐT */}
      {showScheduleModal && (
        <div className="modal show d-block p-2 p-sm-3" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1065 }}>
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "500px" }}>
            <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
              <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2 border-bottom">
                <h6 className="fw-bold mb-0 text-dark">{editingItem ? "Sửa lịch" : "Thêm lịch học, lịch thi"}</h6>
                <button type="button" onClick={() => setShowScheduleModal(false)} className="btn-close" aria-label="Đóng"></button>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="modal-body px-4 py-3 d-flex flex-column gap-3">
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>
                      Môn học *
                    </label>
                    {editingItem ? (
                      <div className="rounded-3 border px-3 py-2 bg-light">
                        <span className="fw-bold text-dark d-block">{formData.subjectName}</span>
                        <small className="text-secondary">
                          <code className="text-primary fw-bold">{formData.subjectCode}</code> • {formData.credits} TC • môn học giữ theo Khung CTĐT
                        </small>
                      </div>
                    ) : loadingCurriculum ? (
                      <div className="text-muted small">Đang tải danh sách môn học...</div>
                    ) : curriculumSubjects.length === 0 ? (
                      <div className="alert alert-warning p-2 small mb-0">
                        Chưa có học phần nào trong Khung CTĐT của Kỳ {formData.semesterIndex}. Vui lòng nạp Khung CTĐT trước!
                      </div>
                    ) : (
                      <select
                        value={selectedPlanId}
                        onChange={handleSelectCurriculumSubject}
                        className="form-select form-select-sm shadow-none"
                      >
                        {curriculumSubjects.map((s) => (
                          <option key={s.curriculum_plan_id} value={s.curriculum_plan_id}>
                            {s.subject_name} ({s.subject_code}){s.is_scheduled ? ", đã có lịch" : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* [LC1] Lớp chính (chọn được khi thêm mới) và các lớp học cùng buổi này */}
                  <div>
                    <label htmlFor="sch-class" className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Lớp</label>
                    <select
                      id="sch-class"
                      value={formData.className}
                      disabled={!!editingItem}
                      onChange={(e) => setFormData({ ...formData, className: e.target.value, sharedClasses: formData.sharedClasses.filter((c) => c.toUpperCase() !== e.target.value.toUpperCase()) })}
                      className="form-select form-select-sm rounded-3 fw-semibold"
                    >
                      <option value="">Chung mọi lớp của khóa</option>
                      {[...new Set([...classOptions, formData.className].filter(Boolean))].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <ClassPicker
                    value={formData.sharedClasses}
                    onChange={(list) => setFormData((prev) => ({ ...prev, sharedClasses: list }))}
                    classes={classes}
                    exclude={formData.className}
                  />
                  {editingItem && (
                    <label className="d-flex align-items-start gap-2" style={{ cursor: "pointer" }}>
                      <input type="checkbox" className="form-check-input mt-1 flex-shrink-0" checked={!!formData.applyShared} onChange={(e) => setFormData({ ...formData, applyShared: e.target.checked })} />
                      <span style={{ fontSize: "13px" }}>Áp dụng các lớp học cùng này cho mọi buổi của môn (cùng lớp, cùng giảng viên)</span>
                    </label>
                  )}

                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Ngày học *</label>
                      <input
                        type="date"
                        required
                        value={formData.specificDate}
                        onChange={(e) => setFormData({ ...formData, specificDate: e.target.value })}
                        className="form-control form-control-sm rounded-3 fw-bold"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Phòng học *</label>
                      <input
                        type="text"
                        required
                        placeholder="VD: C201"
                        value={formData.room}
                        onChange={(e) => setFormData({ ...formData, room: e.target.value })}
                        className="form-control form-control-sm rounded-3 fw-bold"
                      />
                    </div>
                  </div>

                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Tiết bắt đầu *</label>
                      <input
                        type="number" min="1" max="12" required
                        value={formData.startPeriod}
                        onChange={(e) => setFormData({ ...formData, startPeriod: Number(e.target.value) })}
                        className="form-control form-control-sm text-center fw-bold"
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Tiết kết thúc *</label>
                      <input
                        type="number" min="1" max="12" required
                        value={formData.endPeriod}
                        onChange={(e) => setFormData({ ...formData, endPeriod: Number(e.target.value) })}
                        className="form-control form-control-sm text-center fw-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Giảng viên giảng dạy</label>
                    <input
                      type="text"
                      placeholder="VD: ThS. Nguyễn Văn A"
                      value={formData.teacherName}
                      onChange={(e) => setFormData({ ...formData, teacherName: e.target.value })}
                      className="form-control form-control-sm rounded-3 fw-semibold"
                    />
                  </div>

                  {/* [S3] Loại lịch và ghi chú (trước đây mọi lịch đều thành "Lý thuyết") */}
                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Loại lịch</label>
                    <select
                      value={formData.scheduleType}
                      onChange={(e) => setFormData({ ...formData, scheduleType: e.target.value })}
                      className="form-select form-select-sm rounded-3 fw-semibold"
                    >
                      <option value="study">Lý thuyết</option>
                      <option value="practice">Thực hành</option>
                      <option value="exam">Lịch thi</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label text-secondary fw-bold mb-1" style={{ fontSize: "12px" }}>Ghi chú</label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      placeholder="VD: Mang laptop, học bù..."
                      value={formData.note}
                      onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                      className="form-control form-control-sm rounded-3"
                    />
                  </div>
                </div>

                <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
                  <button type="button" onClick={() => setShowScheduleModal(false)} className="btn btn-light rounded-pill px-3.5 py-1.5 small border">Hủy</button>
                  <button
                    type="submit"
                    disabled={(!editingItem && curriculumSubjects.length === 0) || isBusy("handleSubmit")}
                    className="btn btn-primary rounded-pill px-4 py-1.5 small border-0 text-white"
                    style={{ background: "#185bf0" }}
                  >
                    {isBusy("handleSubmit") ? "Đang lưu..." : editingItem ? "Lưu thay đổi" : "Lưu lịch"}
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

export default ManageSchedules;