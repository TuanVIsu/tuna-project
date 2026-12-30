// src/components/AcademicSurveyModal.jsx
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ScreenBar } from "./ScreenBar";

import { API_BASE } from "../config";
import { useBackLayer } from "../services/backStack";

const DEFAULT_MAJORS = [
  { major_name: "Hệ Thống Thông Tin", icon: "bi-hdd-network", semesters_per_year: 3, total_years: 4 },
  { major_name: "Công Nghệ Thông Tin", icon: "bi-cpu", semesters_per_year: 3, total_years: 4 },
  { major_name: "Kỹ Thuật Phần Mềm", icon: "bi-code-square", semesters_per_year: 3, total_years: 4 },
  { major_name: "An Ninh Mạng", icon: "bi-shield-lock", semesters_per_year: 3, total_years: 4 },
];

const STEP_TITLES = ["Bạn đang học gì?", "Bạn nắm môn nào tới đâu?", "Mục tiêu của bạn"];
const LEVELS = [
  { id: "weak", label: "Còn yếu", on: "bg-rose-600 text-white border-rose-600" },
  { id: "medium", label: "Tạm ổn", on: "bg-amber-400 text-slate-900 border-amber-400" },
  { id: "good", label: "Nắm tốt", on: "bg-emerald-700 text-white border-emerald-700" },
];
const LABEL = "m-0 mb-2 text-sm font-bold text-slate-800";
const INPUT = "w-full h-11 px-3 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0045ce]";
const choice = (active) =>
  `press min-h-[44px] px-1 py-2 rounded-xl border text-[13px] font-bold text-center ${
    active ? "bg-[#0045ce] text-white border-[#0045ce]" : "bg-white text-slate-700 border-slate-200"
  }`;

const safeParseJSON = (raw, fallback = {}) => {
  if (!raw || raw === "undefined" || raw === "null") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch (e) {
    return fallback;
  }
};

export const AcademicSurveyModal = ({ isOpen, onSave, onDismiss }) => {
  useBackLayer(isOpen && !!onDismiss, onDismiss);
  const { detectedYear, detectedCohort, detectedMajor, detectedGpa } = useMemo(() => {
    let studentCode = "";
    let faculty = "Hệ Thống Thông Tin";
    let defaultGpa = 3.0;

    try {
      const rawUser = localStorage.getItem("user");
      const rawUserInfo = localStorage.getItem("user_info");
      const u = safeParseJSON(
        rawUser && rawUser !== "undefined" ? rawUser : rawUserInfo,
        {}
      );
      studentCode = u.student_code || u.email || "";
      if (u.faculty && u.faculty !== "undefined") faculty = u.faculty;
      if (u.gpa && !isNaN(parseFloat(u.gpa))) defaultGpa = parseFloat(u.gpa);
    } catch (e) {}

    if (!studentCode || studentCode === "undefined") {
      const backupId = localStorage.getItem("tuna_user_id");
      const backupEmail = localStorage.getItem("user_email");
      studentCode =
        (backupId && backupId !== "undefined" ? backupId : "") ||
        (backupEmail && backupEmail !== "undefined" ? backupEmail : "");
    }

    const match =
      String(studentCode).match(/(?:20)?(2[0-6])\d{5}/) ||
      String(studentCode).match(/K?(2[0-6])/i);
    const admissionYearShort = match ? parseInt(match[1], 10) : 23;
    const admissionYearFull = 2000 + admissionYearShort;

    const currentYear = new Date().getFullYear();
    let calcYear = currentYear - admissionYearFull + 1;
    if (calcYear < 1) calcYear = 1;
    if (calcYear > 4) calcYear = 4;

    return {
      detectedYear: calcYear,
      detectedCohort: `K${admissionYearShort}`,
      detectedMajor: faculty,
      detectedGpa: defaultGpa,
    };
  }, []);

  const [major, setMajor] = useState(detectedMajor);
  const [year, setYear] = useState(detectedYear);
  const [semester, setSemester] = useState(1);
  const [semestersPerYear, setSemestersPerYear] = useState(3);
  const [totalYears, setTotalYears] = useState(4);
  const [availableMajors, setAvailableMajors] = useState(DEFAULT_MAJORS);
  const [dbSubjects, setDbSubjects] = useState([]);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false);
  const [subjectLevels, setSubjectLevels] = useState({});
  const [customSubjectInput, setCustomSubjectInput] = useState("");
  const [currentGpa, setCurrentGpa] = useState(detectedGpa);
  const [targetGoal, setTargetGoal] = useState("KhaGioi");
  const [dailyPace, setDailyPace] = useState(15);
  const [reminderTime, setReminderTime] = useState("20:00");
  const [toastMessage, setToastMessage] = useState(null);
  // [UX-SV1] Khảo sát chia 3 bước ngắn: ngành và học kỳ -> môn học -> mục tiêu
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef(null);

  // State điều khiển Custom Dropdowns 
  const [openDropdown, setOpenDropdown] = useState(null); // 'major'
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const showToast = (message, type = "success") => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3200);
  };

  const getMajorIcon = (majorName = "") => {
    const lower = majorName.toLowerCase();
    if (lower.includes("hệ thống")) return "bi-hdd-network";
    if (lower.includes("công nghệ")) return "bi-cpu";
    if (lower.includes("phần mềm")) return "bi-code-square";
    if (lower.includes("an ninh") || lower.includes("an toàn")) return "bi-shield-lock";
    return "bi-journal-code";
  };

  const fetchMajorsMeta = useCallback(async (selectedMajorName) => {
    try {
      const res = await fetch(`${API_BASE}/faculty-majors`, {
        headers: {
          "Content-Type": "application/json",
          "bypass-tunnel-reminder": "true",
        },
      });
      if (!res.ok) return;
      const text = await res.text();
      const json = safeParseJSON(text, null);

      if (json && json.success && Array.isArray(json.data) && json.data.length > 0) {
        const formatted = json.data.map((m) => ({
          ...m,
          major_name: m.major_name || m.name || "Chuyên ngành",
          icon: m.icon || getMajorIcon(m.major_name || m.name),
          semesters_per_year: Number(m.semesters_per_year) || 3,
          total_years: Math.ceil(Number(m.total_years) || 4),
        }));
        setAvailableMajors(formatted);

        const targetName = selectedMajorName || detectedMajor;
        const currentMeta = formatted.find(
          (m) => m.major_name.toLowerCase() === targetName.toLowerCase()
        );
        if (currentMeta) {
          setSemestersPerYear(currentMeta.semesters_per_year);
          setTotalYears(currentMeta.total_years);
        }
      }
    } catch (e) {}
  }, [detectedMajor]);

  const fetchSubjectsFromDB = useCallback(
    async (selectedMajor, selectedYear, selectedSem, selectedCohort, currentSemPerYear = 3) => {
      setIsLoadingSubjects(true);
      try {
        const cohortParam = selectedCohort || detectedCohort;
        const semIndex = (Number(selectedYear) - 1) * Number(currentSemPerYear) + Number(selectedSem);

        const res = await fetch(
          `${API_BASE}/curriculum?major=${encodeURIComponent(
            selectedMajor
          )}&year=${selectedYear}&semester=${selectedSem}&semester_index=${semIndex}&cohort=${encodeURIComponent(
            cohortParam
          )}`,
          {
            headers: {
              "Content-Type": "application/json",
              "bypass-tunnel-reminder": "true",
            },
          }
        );

        const text = await res.text();
        const json = safeParseJSON(text, { success: false, data: [] });

        if (json.semesters_per_year) {
          setSemestersPerYear(Number(json.semesters_per_year));
        }

        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          const normalized = json.data.map((item) => ({
            subjectCode: item.subject_code || item.subjectCode || "",
            subjectName: item.subject_name || item.subjectName || "Môn học chuyên ngành",
            credits: item.credits || 3,
            subjectType: item.subject_type || "mandatory",
            isCustom: false,
          }));

          setDbSubjects(normalized);
          const init = {};
          normalized.forEach((item) => {
            if (item.subjectName && item.subjectName !== "undefined") {
              init[item.subjectName] = "medium";
            }
          });
          setSubjectLevels(init);
        } else {
          setDbSubjects([]);
          setSubjectLevels({});
        }
      } catch (err) {
        console.error("Lỗi nạp môn học từ CSDL:", err.message);
        setDbSubjects([]);
        setSubjectLevels({});
      } finally {
        setIsLoadingSubjects(false);
      }
    },
    [detectedCohort]
  );

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setSaving(false);

    let initMajor = detectedMajor;
    let initYear = detectedYear;
    let initSem = 1;

    const savedRaw = localStorage.getItem("user_academic_profile");
    const parsed = safeParseJSON(savedRaw, null);

    if (parsed && Object.keys(parsed).length > 0) {
      if (parsed.major && parsed.major !== "undefined") {
        initMajor = parsed.major;
        setMajor(parsed.major);
      }
      if (parsed.year) {
        initYear = Number(parsed.year);
        setYear(Number(parsed.year));
      }
      if (parsed.semester) {
        initSem = Number(parsed.semester);
        setSemester(Number(parsed.semester));
      }
      if (parsed.currentGpa !== undefined) setCurrentGpa(parsed.currentGpa);
      if (parsed.targetGoal) setTargetGoal(parsed.targetGoal);
      if (parsed.dailyPace) setDailyPace(Number(parsed.dailyPace));
      if (parsed.reminderTime) setReminderTime(parsed.reminderTime);

      fetchMajorsMeta(initMajor);
      fetchSubjectsFromDB(initMajor, initYear, initSem, detectedCohort, semestersPerYear).then(() => {
        if (parsed.subjectLevels && typeof parsed.subjectLevels === "object") {
          const cleanLevels = {};
          Object.keys(parsed.subjectLevels).forEach((k) => {
            if (k && k !== "undefined") {
              cleanLevels[k] = parsed.subjectLevels[k];
            }
          });
          // Nếu có môn học trong bộ nhớ tạm, ưu tiên merge đè lên dbSubjects
          if (Object.keys(cleanLevels).length > 0) {
              setSubjectLevels(cleanLevels);
          }
        }
      });
      return;
    }

    setMajor(initMajor);
    setYear(initYear);
    setSemester(initSem);
    fetchMajorsMeta(initMajor);
    fetchSubjectsFromDB(initMajor, initYear, initSem, detectedCohort, semestersPerYear);
  }, [isOpen, detectedMajor, detectedYear, detectedCohort, fetchMajorsMeta, fetchSubjectsFromDB]);

  const handleSelectMajor = (newMajor) => {
    setMajor(newMajor);
    setOpenDropdown(null);
    const meta = availableMajors.find((m) => (m.major_name || m.name) === newMajor);
    let nextSemPerYear = semestersPerYear;
    if (meta?.semesters_per_year) {
      nextSemPerYear = Number(meta.semesters_per_year);
      setSemestersPerYear(nextSemPerYear);
    }
    if (meta?.total_years) {
      setTotalYears(Math.ceil(Number(meta.total_years)));
    }
    const validSem = semester > nextSemPerYear ? 1 : semester;
    if (validSem !== semester) setSemester(validSem);

    fetchSubjectsFromDB(newMajor, year, validSem, detectedCohort, nextSemPerYear);
  };

  const handleSelectYear = (newYear) => {
    const val = Number(newYear);
    setYear(val);
    fetchSubjectsFromDB(major, val, semester, detectedCohort, semestersPerYear);
  };

  const handleSelectSemester = (newSemester) => {
    const val = Number(newSemester);
    setSemester(val);
    fetchSubjectsFromDB(major, year, val, detectedCohort, semestersPerYear);
  };

  const semesterButtons = useMemo(() => {
    const count = Math.max(1, Number(semestersPerYear) || 3);
    const list = [];
    for (let i = 1; i <= count; i++) {
      list.push({ id: i });
    }
    return list;
  }, [semestersPerYear]);

  const allDisplaySubjects = useMemo(() => {
    const dbNames = new Set(dbSubjects.map((s) => s.subjectName));
    const customSubs = Object.keys(subjectLevels)
      .filter((name) => name && name !== "undefined" && !dbNames.has(name))
      .map((name) => ({
        subjectCode: "",
        subjectName: name,
        credits: "Tự chọn",
        subjectType: "elective",
        isCustom: true,
      }));
    return [...dbSubjects, ...customSubs];
  }, [dbSubjects, subjectLevels]);

  const selectedCount = useMemo(() => {
    return Object.keys(subjectLevels).filter((k) => k && k !== "undefined").length;
  }, [subjectLevels]);

  if (!isOpen) return null;

  const toggleSubject = (subName) => {
    if (!subName || subName === "undefined") return;
    setSubjectLevels((prev) => {
      const updated = { ...prev };
      if (updated[subName]) delete updated[subName];
      else updated[subName] = "medium";
      return updated;
    });
  };

  const toggleAllSubjects = () => {
    if (selectedCount === allDisplaySubjects.length && allDisplaySubjects.length > 0) {
      setSubjectLevels({});
    } else {
      const next = {};
      allDisplaySubjects.forEach((s) => {
        if (s.subjectName && s.subjectName !== "undefined") {
          next[s.subjectName] = subjectLevels[s.subjectName] || "medium";
        }
      });
      setSubjectLevels(next);
    }
  };

  const changeLevel = (subName, level, e) => {
    e.stopPropagation();
    if (!subName || subName === "undefined") return;
    setSubjectLevels((prev) => ({ ...prev, [subName]: level }));
  };

  const handleAddCustomSubject = () => {
    const trimmed = customSubjectInput.trim();
    if (!trimmed || trimmed === "undefined") return;
    setSubjectLevels((prev) => ({ ...prev, [trimmed]: "medium" }));
    setCustomSubjectInput("");
    showToast(`Đã thêm môn ${trimmed}`);
  };

  // ĐÃ SỬA: Lưu đúng biến major, year, semester và chuyển thẳng các môn học qua để Python xếp lịch
  const goStep = (n) => {
    setStep(n);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const handleNext = () => {
    if (step === 2 && selectedCount === 0) {
      showToast("Chọn ít nhất 1 môn để tiếp tục", "error");
      return;
    }
    goStep(step + 1);
  };

  const handleConfirm = async () => {
    if (saving) return;
    const selectedSubs = Object.keys(subjectLevels).filter(
      (s) => s && s.trim() !== "" && s !== "undefined"
    );

    if (selectedSubs.length === 0) {
      showToast("Chọn ít nhất 1 môn để tạo lộ trình", "error");
      goStep(2);
      return;
    }

    const cleanSubjectLevels = {};
    selectedSubs.forEach((sub) => {
      cleanSubjectLevels[sub] = subjectLevels[sub] || "medium";
    });

    const parsedGpa = Math.min(4.0, Math.max(0.0, Number(currentGpa) || 3.0));

    const studyPlan = {
      major,
      cohort: detectedCohort,
      year: Number(year),
      semester: Number(semester),
      semesterIndex: (Number(year) - 1) * Number(semestersPerYear) + Number(semester),
      subjects: selectedSubs,
      subjectLevels: cleanSubjectLevels,
      currentGpa: parsedGpa,
      targetGoal,
      dailyPace: Number(dailyPace),
      reminderTime,
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    localStorage.setItem("user_academic_profile", JSON.stringify(studyPlan));
    showToast("Đã lưu lộ trình của bạn");

    if (onSave) {
      // Đóng modal sau 500ms và kích hoạt lại hàm fetch phía bên ngoài với data mới nhất
      setTimeout(() => onSave(studyPlan), 500);
    }
  };

  const majorsListToRender =
    Array.isArray(availableMajors) && availableMajors.length > 0
      ? availableMajors
      : DEFAULT_MAJORS;

  return (
    <div
      ref={scrollRef}
      className="animate-in slide-in-from-bottom fixed inset-0 w-full h-full bg-[#F4F7FE] flex flex-col z-[1200] overflow-y-auto overflow-x-hidden select-none"
    >
      {toastMessage && (
        <div
          className="fixed top-20 left-3 right-3 z-[1300] flex items-center justify-between p-3.5 rounded-2xl shadow-xl border transition-all duration-300 backdrop-blur-md break-words"
          style={{
            backgroundColor:
              toastMessage.type === "error"
                ? "rgba(185, 28, 28, 0.97)"
                : "rgba(4, 120, 87, 0.97)",
            color: "white",
            borderColor: toastMessage.type === "error" ? "#f87171" : "#34d399",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center text-sm shrink-0">
              <i
                className={`bi ${
                  toastMessage.type === "error"
                    ? "bi-exclamation-triangle-fill"
                    : "bi-check2-circle"
                } text-base`}
              ></i>
            </span>
            <span className="text-xs font-black break-words leading-snug">
              {toastMessage.message}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)} aria-label="Đóng thông báo"
            className="tap-target w-6 h-6 rounded-full bg-white/20 text-white flex items-center justify-center border-0 cursor-pointer shrink-0 ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* [N7] Thanh trên dùng chung */}
      <ScreenBar
        title={STEP_TITLES[step - 1]}
        subtitle={`Bước ${step}/3`}
        onBack={step > 1 ? () => goStep(step - 1) : onDismiss}
      />

      <div className="px-4 pt-3 flex gap-1.5 max-w-lg mx-auto w-full" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-amber-400" : "bg-slate-200"}`} />
        ))}
      </div>

      <div className="p-4 flex-1 max-w-lg mx-auto w-full flex flex-col gap-4">
        {/* Bước 1: ngành, năm, học kỳ */}
        {step === 1 && (
          <>
            <div className="card-soft p-4 relative z-20" ref={dropdownRef}>
              <p className={LABEL}>Ngành học</p>
              <button
                type="button"
                aria-expanded={openDropdown === "major"}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenDropdown((prev) => (prev === "major" ? null : "major"));
                }}
                className="press w-full min-h-[48px] flex items-center justify-between gap-2 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-900 text-left"
              >
                <span className="wrap-name min-w-0">{major || "Chọn ngành"}</span>
                <i className={`bi bi-chevron-down text-xs text-slate-500 shrink-0 transition-transform duration-200 ${openDropdown === "major" ? "rotate-180" : ""}`} aria-hidden="true"></i>
              </button>
              {openDropdown === "major" && (
                <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200 py-1 animate-in fade-in" onClick={(e) => e.stopPropagation()}>
                  {majorsListToRender.map((item, idx) => {
                    const name = item.major_name || item.name;
                    const isSelected = major === name;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectMajor(name)}
                        className={`w-full min-h-[44px] text-left px-3.5 py-2 text-sm font-semibold flex items-center justify-between gap-2 border-0 ${
                          isSelected ? "bg-blue-50 text-[#0045ce]" : "bg-white text-slate-800"
                        }`}
                      >
                        <span className="wrap-name min-w-0">{name}</span>
                        {isSelected && <i className="bi bi-check-lg shrink-0" aria-hidden="true"></i>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card-soft p-4">
              <p className={LABEL}>Bạn đang học năm mấy?</p>
              <div className={totalYears > 4 ? "grid grid-cols-3 gap-2" : "grid grid-cols-4 gap-2"}>
                {Array.from({ length: totalYears || 4 }, (_, idx) => idx + 1).map((y) => (
                  <button type="button" key={y} aria-pressed={Number(year) === y} onClick={() => handleSelectYear(y)} className={choice(Number(year) === y)}>
                    Năm {y}
                  </button>
                ))}
              </div>
              <p className={`${LABEL} mt-4`}>Học kỳ</p>
              <div className={semesterButtons.length > 3 ? "grid grid-cols-2 gap-2" : "grid grid-cols-3 gap-2"}>
                {semesterButtons.map((sem) => (
                  <button type="button" key={sem.id} aria-pressed={Number(semester) === sem.id} onClick={() => handleSelectSemester(sem.id)} className={choice(Number(semester) === sem.id)}>
                    {sem.id === 3 ? "Kỳ 3 (hè)" : `Kỳ ${sem.id}`}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Bước 2: môn học và mức nắm bài */}
        {step === 2 && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="m-0 text-sm font-semibold text-slate-700">Đã chọn {selectedCount} môn</p>
              {allDisplaySubjects.length > 0 && (
                <button type="button" onClick={toggleAllSubjects} className="press h-10 px-2 border-0 bg-transparent text-[13px] font-bold text-[#0045ce]">
                  {selectedCount === allDisplaySubjects.length ? "Bỏ chọn hết" : "Chọn tất cả"}
                </button>
              )}
            </div>

            {isLoadingSubjects ? (
              <div className="card-soft py-8 text-center text-sm font-semibold text-slate-600">
                <span className="spinner-border spinner-border-sm text-[#0045ce] me-2"></span>Đang tải môn học…
              </div>
            ) : allDisplaySubjects.length === 0 ? (
              <div className="card-soft p-4 text-center text-sm text-slate-600">
                Học kỳ này chưa có danh sách môn. Bạn thêm môn ở ô bên dưới nhé.
              </div>
            ) : (
              allDisplaySubjects.map((sub, idx) => {
                const subName = sub.subjectName;
                if (!subName || subName === "undefined") return null;
                const isChecked = !!subjectLevels[subName];
                const currentLvl = subjectLevels[subName] || "medium";
                return (
                  <div key={`${subName}-${idx}`} className={`rounded-2xl border bg-white p-3 ${isChecked ? "border-[#0045ce]" : "border-slate-200"}`}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => toggleSubject(subName)}
                      className="w-full min-h-[40px] flex items-center justify-between gap-3 border-0 bg-transparent p-0 text-left"
                    >
                      <span className={`text-[15px] font-semibold leading-snug wrap-name min-w-0 ${isChecked ? "text-slate-900" : "text-slate-600"}`}>{subName}</span>
                      <i className={`bi text-xl shrink-0 ${isChecked ? "bi-check-circle-fill text-[#0045ce]" : "bi-circle text-slate-400"}`} aria-hidden="true"></i>
                    </button>
                    {isChecked && (
                      <div className="grid grid-cols-3 gap-1.5 mt-2" role="radiogroup" aria-label={`Mức nắm môn ${subName}`}>
                        {LEVELS.map((lv) => (
                          <button
                            key={lv.id}
                            type="button"
                            role="radio"
                            aria-checked={currentLvl === lv.id}
                            onClick={(e) => changeLevel(subName, lv.id, e)}
                            className={`h-10 rounded-xl border text-[13px] font-bold ${currentLvl === lv.id ? lv.on : "bg-white text-slate-700 border-slate-200"}`}
                          >
                            {lv.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={customSubjectInput}
                onChange={(e) => setCustomSubjectInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomSubject();
                  }
                }}
                placeholder="Thêm môn khác"
                aria-label="Thêm môn khác"
                className="flex-1 min-w-0 h-11 px-3 bg-white border border-slate-300 rounded-xl text-sm font-medium focus:outline-none focus:border-[#0045ce]"
              />
              <button type="button" onClick={handleAddCustomSubject} className="press h-11 px-4 bg-white text-[#0045ce] rounded-xl font-bold text-sm border border-[#0045ce] shrink-0">
                Thêm
              </button>
            </div>
          </div>
        )}

        {/* Bước 3: mục tiêu, điểm, thời gian học */}
        {step === 3 && (
          <>
            <div className="card-soft p-4">
              <p className={LABEL}>Mục tiêu của bạn</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "QuaMon", label: "Qua môn", gpa: "2.0 – 2.5" },
                  { id: "KhaGioi", label: "Khá, giỏi", gpa: "3.0 – 3.5" },
                  { id: "HocBong", label: "Học bổng", gpa: "Từ 3.6" },
                ].map((g) => (
                  <button type="button" key={g.id} aria-pressed={targetGoal === g.id} onClick={() => setTargetGoal(g.id)} className={choice(targetGoal === g.id)}>
                    {g.label}
                    <span className={`block text-xs font-medium mt-0.5 ${targetGoal === g.id ? "text-blue-100" : "text-slate-500"}`}>{g.gpa}</span>
                  </button>
                ))}
              </div>
              <label htmlFor="sv-gpa" className={`${LABEL} mt-4 block`}>Điểm trung bình hiện tại (thang 4)</label>
              <input
                id="sv-gpa"
                type="number"
                step="0.05"
                min="0.0"
                max="4.0"
                value={currentGpa}
                onChange={(e) => setCurrentGpa(e.target.value)}
                placeholder="3.0"
                className={INPUT}
              />
            </div>

            <div className="card-soft p-4">
              <p className={LABEL}>Mỗi ngày học bao lâu?</p>
              <div className="grid grid-cols-3 gap-2">
                {[15, 30, 45].map((pace) => (
                  <button type="button" key={pace} aria-pressed={dailyPace === pace} onClick={() => setDailyPace(pace)} className={choice(dailyPace === pace)}>
                    {pace} phút
                  </button>
                ))}
              </div>
              <label htmlFor="sv-remind" className={`${LABEL} mt-4 block`}>Giờ nhắc học</label>
              <input id="sv-remind" type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className={INPUT} />
            </div>
          </>
        )}
      </div>

      <div
        className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 pt-3 shrink-0"
        style={{ paddingBottom: "calc(var(--sab, 0px) + 12px)" }}
      >
        <button
          type="button"
          disabled={saving || (step === 2 && isLoadingSubjects)}
          onClick={step < 3 ? handleNext : handleConfirm}
          className="press btn-accent w-full max-w-lg mx-auto !flex !h-12"
        >
          {saving && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
          {step < 3 ? "Tiếp tục" : saving ? "Đang tạo lộ trình…" : "Tạo lộ trình"}
        </button>
      </div>
    </div>
  );
};
