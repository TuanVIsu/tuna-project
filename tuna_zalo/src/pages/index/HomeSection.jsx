// src/pages/index/HomeSection.jsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { AcademicSurveyModal } from "../../components/AcademicSurveyModal";
import { ScheduleModal } from "../../components/ScheduleModal";
import { LibraryModal } from "../../components/LibraryModal";

import { API_BASE } from "../../config";
import { getDaily, setDaily } from "../../services/dailyProgress";
import { useBackLayer } from "../../services/backStack";

export const HomeSection = ({ currentUser, onNavigate }) => {
  const [academicProfile, setAcademicProfile] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [dbTimelinesToday, setDbTimelinesToday] = useState([]);
  const [isTimelineLoading, setIsTimelineLoading] = useState(false);

  const [showSurveyModal, setShowSurveyModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  
  const [currentTaskIdx, setCurrentTaskIdx] = useState(0);

  // 1. Đồng bộ ID người dùng an toàn
  const myUserId = useMemo(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || localStorage.getItem("user_info") || "{}");
      const id = u.student_code || u.studentCode || u.id || u.zalo_id || u.email;
      if (id && id !== "undefined" && id !== "null") return String(id).trim();
    } catch (e) {}

    const directId = currentUser?.student_code || currentUser?.studentCode || currentUser?.id || currentUser?.zalo_id || currentUser?.email;
    if (directId) return String(directId).trim();

    const savedId = localStorage.getItem("tuna_user_id");
    return (savedId && savedId !== "undefined" && savedId !== "null") ? String(savedId).trim() : "";
  }, [currentUser]);

  const [streakCount, setStreakCount] = useState(() => {
    return Number(localStorage.getItem("user_current_streak") || 0);
  });

  const getTodayDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const todayStr = useMemo(() => getTodayDateString(), []);

  const loadStoredData = useCallback(() => {
    try {
      const savedProfile = localStorage.getItem("user_academic_profile");
      if (savedProfile && savedProfile !== "undefined") {
        setAcademicProfile(JSON.parse(savedProfile));
      } else if (currentUser) {
        setShowSurveyModal(true);
      }

      const savedSchedules = localStorage.getItem("user_custom_schedules");
      if (savedSchedules && savedSchedules !== "undefined") {
        setSchedules(JSON.parse(savedSchedules));
      }

      const cachedTodayTasks = localStorage.getItem("tuna_today_tasks");
      if (cachedTodayTasks) {
        const parsed = JSON.parse(cachedTodayTasks);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDbTimelinesToday(parsed);
        }
      }

      const currentStreak = Number(localStorage.getItem("user_current_streak") || 0);
      setStreakCount(currentStreak);
    } catch (e) {
      console.error("Lỗi nạp dữ liệu cá nhân:", e);
    }
  }, [currentUser]);

  useEffect(() => {
    loadStoredData();
  }, [loadStoredData]);

  const fetchStreak = useCallback(async () => {
    if (!myUserId) return;
    try {
      const res = await fetch(`${API_BASE}/streak/${encodeURIComponent(myUserId)}`);
      const data = await res.json();
      if (data.success) {
        const streakVal = Number(data.current_streak) || 0;
        setStreakCount(streakVal);
        localStorage.setItem("user_current_streak", String(streakVal));
        if (data.xp_points !== undefined) {
          localStorage.setItem("user_study_xp", String(data.xp_points));
        }
      }
    } catch (err) {
      console.error("Lỗi lấy thông tin streak:", err);
    }
  }, [myUserId]);

  useEffect(() => {
    fetchStreak();
  }, [fetchStreak]);

  const fetchTodayTimeline = useCallback(async () => {
    if (!myUserId) return;
    setIsTimelineLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/timelines?userId=${encodeURIComponent(myUserId)}&startDate=${todayStr}&endDate=${todayStr}`,
        {
          headers: {
            "Content-Type": "application/json",
            "x-user-id": myUserId,
          },
        }
      );
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const formatted = json.data.map((item) => {
          let d = item.timelineDate || item.timeline_date || "";
          if (d.includes("T")) d = d.split("T")[0];
          return {
            ...item,
            timelineDate: d,
            timeline_date: d,
          };
        });

        const todayItems = formatted.filter((t) => t.timelineDate === todayStr);
        setDbTimelinesToday(todayItems);
        localStorage.setItem("tuna_today_tasks", JSON.stringify(todayItems));
      }
    } catch (err) {
      console.error("Lỗi nạp lịch trình hôm nay:", err);
    } finally {
      setIsTimelineLoading(false);
    }
  }, [todayStr, myUserId]);

  useEffect(() => {
    fetchTodayTimeline();
  }, [fetchTodayTimeline]);

  // Kiểm tra trạng thái hoàn thành đồng bộ với TasksSection
  const checkTaskCompletion = useCallback((subjectName, type = "quiz") => {
    const keyQuiz1 = `daily_quiz_completed_${subjectName}_${todayStr}`;
    const keyQuiz2 = `daily_quiz_completed_${todayStr}`;
    const keyFlash1 = `daily_flash_completed_${subjectName}_${todayStr}`;
    const keyFlash2 = `daily_flash_completed_${todayStr}`;
    const keyGeneral = `daily_completed_date_${subjectName}`;

    if (type === "quiz") {
      return (
        getDaily(keyQuiz1) === "true" ||
        getDaily(keyQuiz2) === "true" ||
        getDaily(keyGeneral) === todayStr
      );
    }
    return (
      getDaily(keyFlash1) === "true" ||
      getDaily(keyFlash2) === "true" ||
      getDaily(keyQuiz1) === "true" ||
      getDaily(keyGeneral) === todayStr
    );
  }, [todayStr]);

  const todaySchedules = useMemo(() => {
    const scheduleItems = [];

    let matchedSchedules = schedules.filter((s) => s.date === todayStr);
    if (matchedSchedules.length === 0 && schedules.length > 0) {
      const currentDayOfWeek = new Date().getDay();
      const matchedByDay = schedules.filter((s) => {
        if (!s.date) return false;
        const [y, m, d] = s.date.split("-").map(Number);
        return new Date(y, m - 1, d).getDay() === currentDayOfWeek;
      });
      matchedSchedules = matchedByDay.length > 0 ? matchedByDay : [];
    }

    matchedSchedules.forEach((item) => {
      scheduleItems.push({
        id: `class_${item.id}`,
        title: item.title,
        time: `${item.period ? `Tiết ${item.period} • ` : ""}${item.time || "07:30 - 09:50"} • Phòng ${item.room || "C201"}`,
        badge: item.category === "exam" ? "Lịch thi" : item.category === "online" ? "Trực tuyến" : "Chính khóa",
        badgeStyle:
          item.category === "exam"
            ? "bg-amber-50 text-amber-700 border border-amber-200"
            : item.category === "online"
            ? "bg-purple-50 text-purple-700 border border-purple-200"
            : "bg-blue-50 text-blue-700 border border-blue-200",
        borderLeft: item.category === "exam" ? "border-l-amber-500" : "border-l-blue-600",
        action: () => setShowScheduleModal(true),
      });
    });

    dbTimelinesToday.forEach((item) => {
      const isDone = item.isCompleted || item.is_completed || checkTaskCompletion(item.subject);
      const isDoc = item.task_type === "doc_study" || item.taskType === "doc_study";
      const isQuiz = item.task_type === "quiz" || item.taskType === "quiz";

      let badgeName = isDone ? "✓ Hoàn thành" : isDoc ? "Tài liệu" : isQuiz ? "Luyện đề" : "Flashcard";
      let badgeStyle = isDone
        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
        : isDoc
        ? "bg-amber-50 text-amber-700 border border-amber-200"
        : "bg-indigo-50 text-indigo-700 border border-indigo-200";
      let borderLeft = isDone ? "border-l-emerald-500" : isDoc ? "border-l-amber-500" : "border-l-indigo-600";

      const timeText = item.time_slot || item.timeSlot || "07:45 - 08:30";
      const duration = item.duration_minutes || item.durationMinutes || 30;

      scheduleItems.push({
        id: `timeline_${item.id}`,
        title: item.title,
        time: `${timeText} • ${duration}p • ${item.subject || "Tự học"}`,
        badge: badgeName,
        badgeStyle: badgeStyle,
        borderLeft: borderLeft,
        action: () => {
          if (isDoc || item.actionTarget === "docs") {
            if (onNavigate) onNavigate("docs");
            else setShowLibraryModal(true);
          } else {
            if (onNavigate) onNavigate("tasks");
          }
        },
      });
    });

    return scheduleItems;
  }, [schedules, dbTimelinesToday, todayStr, checkTaskCompletion, onNavigate]);

  const dynamicTaskList = useMemo(() => {
    const rawSubjects = academicProfile?.subjects || [];
    const subjects = rawSubjects.filter(
      (s) => s && String(s).trim() !== "" && String(s) !== "undefined"
    );

    const fallbackSub = "Xây dựng và triển khai TMĐT";
    const sub1 = subjects[0] || fallbackSub;
    const sub2 = subjects[1] || sub1;
    const sub3 = subjects[2] || sub1;

    const isQuizDone = checkTaskCompletion(sub1, "quiz");
    const isFlashDone = checkTaskCompletion(sub2, "flash");

    const paceTime = academicProfile?.dailyPace || 15;

    return [
      {
        id: "daily_task_1",
        tag: isQuizDone ? "Đã hoàn thành" : "Nhiệm vụ hôm nay",
        tagBg: isQuizDone ? "bg-emerald-600 text-white" : "bg-blue-600 text-white",
        title: `Ôn tập trắc nghiệm ${sub1}`,
        desc: isQuizDone
          ? `Bạn đã hoàn thành thử thách môn ${sub1} hôm nay và nhận trọn vẹn điểm thưởng XP.`
          : `Luyện đề trắc nghiệm AI bám sát giáo trình Thư viện theo thời lượng ${paceTime} phút/ngày.`,
        current: isQuizDone ? 1 : 0,
        total: 1,
        isCompleted: isQuizDone,
        actionTarget: isQuizDone ? "done" : "tasks",
      },
      {
        id: "daily_task_2",
        tag: isFlashDone ? "Đã hoàn thành" : "Thử thách Flashcard",
        tagBg: isFlashDone ? "bg-emerald-600 text-white" : "bg-indigo-600 text-white",
        title: `Lật thẻ thuật ngữ môn ${sub2}`,
        desc: isFlashDone
          ? `Đã hoàn tất phiên ghi nhớ thuật ngữ của ngày hôm nay!`
          : `Ghi nhớ các khái niệm cốt lõi của môn ${sub2} để chuẩn bị kiến thức thi kết thúc học phần.`,
        current: isFlashDone ? 1 : 0,
        total: 1,
        isCompleted: isFlashDone,
        actionTarget: isFlashDone ? "done" : "tasks",
      },
      {
        id: "daily_task_3",
        tag: "Tài liệu học tập",
        tagBg: "bg-amber-600 text-white",
        title: `Đọc đề cương & slide ${sub3}`,
        desc: `Mở thư viện khoa để tải tài liệu chính khóa và tóm tắt bài giảng môn ${sub3}.`,
        current: 1,
        total: 1,
        isCompleted: true,
        actionTarget: "docs",
      },
    ];
  }, [academicProfile, checkTaskCompletion]);

  const activeTask = dynamicTaskList[currentTaskIdx] || dynamicTaskList[0];

  const handleTaskAction = () => {
    if (activeTask.actionTarget === "survey") setShowSurveyModal(true);
    else if (activeTask.actionTarget === "tasks") onNavigate && onNavigate("tasks");
    else if (activeTask.actionTarget === "docs") onNavigate && onNavigate("docs");
  };

  // [M3] Danh mục đủ 9 chức năng; Trang chủ hiện 6 mục do sinh viên tự chọn
  const ALL_ACTIONS = [
    { id: "schedule", label: "Lịch học", icon: "bi-calendar3", iconBg: "bg-gradient-to-br from-emerald-400 to-teal-600", glow: "rgba(13,148,136,.55)", action: () => setShowScheduleModal(true) },
    { id: "timeline", label: "Lịch trình", icon: "bi-calendar-week-fill", iconBg: "bg-gradient-to-br from-sky-400 to-indigo-600", glow: "rgba(79,70,229,.5)", action: () => onNavigate && onNavigate("timeline") },
    { id: "library", label: "Thư viện", icon: "bi-collection-play-fill", iconBg: "bg-gradient-to-br from-cyan-400 to-blue-600", glow: "rgba(37,99,235,.5)", action: () => setShowLibraryModal(true) },
    { id: "ranking", label: "Xếp hạng", icon: "bi-trophy-fill", iconBg: "bg-gradient-to-br from-amber-300 to-orange-500", glow: "rgba(234,88,12,.5)", action: () => onNavigate && onNavigate("streak") },
    { id: "tasks", label: "Bài tập", icon: "bi-journal-check", iconBg: "bg-gradient-to-br from-blue-500 to-indigo-700", glow: "rgba(67,56,202,.5)", action: () => onNavigate && onNavigate("tasks") },
    { id: "survey", label: "Khảo sát", icon: "bi-mortarboard-fill", iconBg: "bg-gradient-to-br from-violet-400 to-fuchsia-600", glow: "rgba(192,38,211,.45)", action: () => setShowSurveyModal(true) },
    { id: "aihub", label: "Hỏi AI", icon: "bi-stars", iconBg: "bg-gradient-to-br from-amber-400 to-rose-500", glow: "rgba(244,63,94,.45)", action: () => onNavigate && onNavigate("aihub") },
    { id: "community", label: "Cộng đồng", icon: "bi-chat-square-text-fill", iconBg: "bg-gradient-to-br from-blue-400 to-indigo-600", glow: "rgba(79,70,229,.45)", action: () => onNavigate && onNavigate("community") },
    { id: "profile", label: "Cài đặt", icon: "bi-gear-fill", iconBg: "bg-gradient-to-br from-slate-500 to-slate-800", glow: "rgba(30,41,59,.45)", action: () => onNavigate && onNavigate("profile") },
  ];
  const DEFAULT_SHORTCUTS = ["schedule", "timeline", "library", "ranking", "tasks", "survey"];
  const [shortcutIds, setShortcutIds] = useState(() => {
    try {
      const saved = JSON.parse(getDaily("tuna_home_shortcuts") || "null");
      if (Array.isArray(saved) && saved.length > 0) return saved.slice(0, 6);
    } catch {}
    return DEFAULT_SHORTCUTS;
  });
  const [actionSheet, setActionSheet] = useState(null); // null | "all" | "edit"
  const [draftShortcuts, setDraftShortcuts] = useState([]);
  useBackLayer(!!actionSheet, () => setActionSheet(null));

  const quickActions = shortcutIds.map((id) => ALL_ACTIONS.find((x) => x.id === id)).filter(Boolean);

  const openEditShortcuts = () => {
    setDraftShortcuts(shortcutIds);
    setActionSheet("edit");
  };
  const toggleDraft = (id) =>
    setDraftShortcuts((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 6 ? prev : [...prev, id]
    );
  const saveShortcuts = () => {
    if (draftShortcuts.length === 0) return;
    setShortcutIds(draftShortcuts);
    setDaily("tuna_home_shortcuts", JSON.stringify(draftShortcuts));
    setActionSheet(null);
  };

  // [M2][M4] Lịch học từ hôm nay trở đi (sắp theo ngày rồi theo tiết)
  const periodStart = (p) => {
    const m = String(p || "").match(/\d+/);
    return m ? Number(m[0]) : 99;
  };
  const upcomingClasses = useMemo(() => {
    return (schedules || [])
      .filter((x) => x && x.date && x.date >= todayStr)
      .sort((x, y) => (x.date === y.date ? periodStart(x.period) - periodStart(y.period) : x.date < y.date ? -1 : 1))
      .slice(0, 3);
  }, [schedules, todayStr]);
  const nextToday = upcomingClasses.find((x) => x.date === todayStr) || null;

  const formatDayLabel = (dateStr) => {
    const [y, m, d] = String(dateStr).split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((date - today) / 86400000);
    const dm = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
    if (diff === 0) return "Hôm nay";
    if (diff === 1) return `Ngày mai, ${dm}`;
    const wd = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][date.getDay()];
    return `${wd}, ${dm}`;
  };
  const periodLabel = (p) => String(p || "").replace(/^\s*tiết\s*/i, "").trim();

  const taskTouchX = useRef(null);

  return (
    <div className="flex flex-col gap-3 pb-8 px-1">
      <AcademicSurveyModal
        isOpen={showSurveyModal}
        onSave={async (data) => {
          setAcademicProfile(data);
          setShowSurveyModal(false);
          loadStoredData();

          try {
            await fetch(`${API_BASE}/timelines/generate-wrr-plan`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                userId: myUserId,
                facultyMajor: data?.major || "Hệ Thống Thông Tin",
                year: data?.year || 1,
                semester: data?.semester || 1,
                subjects: data?.subjects || ["Hệ cơ sở dữ liệu"],
                currentGpa: Number(data?.currentGpa) || 3.0,
                goalLevel: data?.targetGoal || "KhaGioi",
                dailyPace: data?.dailyPace || 15,
                startDate: todayStr,
              }),
            });
            // Đồng bộ lại dữ liệu mượt mà, KHÔNG reload trang
            await fetchTodayTimeline();
          } catch (e) {
            console.error("Lỗi tự động kích hoạt thuật toán WRR:", e);
          }
        }}
        onDismiss={() => setShowSurveyModal(false)}
      />

      <ScheduleModal
        isOpen={showScheduleModal}
        onClose={() => {
          setShowScheduleModal(false);
          loadStoredData();
        }}
      />

      <LibraryModal
        isOpen={showLibraryModal}
        onClose={() => setShowLibraryModal(false)}
        userMajor={academicProfile?.major || "Hệ Thống Thông Tin"}
        onNavigateToDocs={() => {
          setShowLibraryModal(false);
          if (onNavigate) onNavigate("docs");
        }}
      />

      {/* [M1][M2] Phần nối của vùng xanh + thẻ "Hôm nay" xếp chồng */}
      <div className="hero-band -mx-4 -mt-3 px-4 pt-1 pb-14 text-white">
        <div className="flex items-center gap-2 min-w-0">
          <i className="bi bi-mortarboard text-blue-200" aria-hidden="true"></i>
          <span className="text-[13px] font-semibold truncate min-w-0">
            {academicProfile?.major || "Hệ Thống Thông Tin"}
          </span>
          <span className="text-xs text-blue-100/80 whitespace-nowrap">
            · N{academicProfile?.year || 1} · HK{academicProfile?.semester || 1}
          </span>
          <button
            type="button"
            onClick={() => setShowSurveyModal(true)}
            aria-label="Đổi lộ trình học tập"
            className="press tap-target ml-auto shrink-0 h-7 px-2.5 rounded-full border border-white/20 text-white text-xs font-semibold flex items-center gap-1"
            style={{ backgroundColor: "rgba(255,255,255,0.12)" }}
          >
            <i className="bi bi-sliders text-amber-300" aria-hidden="true"></i> Đổi
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowScheduleModal(true)}
        className="stack-card press -mt-14 mx-1 text-start bg-white rounded-3xl p-3.5 border border-white shadow-[0_18px_40px_-18px_rgba(0,40,140,0.55)] flex items-center gap-3"
      >
        <span
          className="icon-3d w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-[#0036b0] text-white flex items-center justify-center text-2xl shrink-0"
          style={{ "--glow": "rgba(0,69,206,.55)" }}
        >
          <i className="bi bi-calendar2-week" aria-hidden="true"></i>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-slate-500">Lịch hôm nay</span>
          {nextToday ? (
            <>
              <span className="block text-[15px] font-bold text-slate-900 truncate">{nextToday.title}</span>
              <span className="block text-xs text-slate-600 truncate">
                Tiết {periodLabel(nextToday.period)}
                {nextToday.room ? ` · ${nextToday.room}` : ""}
              </span>
            </>
          ) : (
            <span className="block text-[15px] font-bold text-slate-900">Không có lịch học/thi</span>
          )}
          {dbTimelinesToday.length > 0 && (
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 rounded-full px-2 py-0.5">
              <i className="bi bi-lightning-charge-fill" aria-hidden="true"></i>
              {dbTimelinesToday.length} mục tự học
            </span>
          )}
        </span>
        <i className="bi bi-chevron-right text-slate-400 shrink-0" aria-hidden="true"></i>
      </button>

      {/* [M3] Chức năng */}
      <section className="mt-2">
        <div className="flex items-center justify-between gap-2 px-1 mb-2">
          <h3 className="section-title">Chức năng</h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActionSheet("all")}
              aria-label="Xem tất cả chức năng"
              className="press w-10 h-10 rounded-2xl border border-slate-200 bg-white text-slate-700 flex items-center justify-center"
            >
              <i className="bi bi-grid-fill" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              onClick={openEditShortcuts}
              className="press h-10 px-3.5 rounded-2xl border border-slate-200 bg-white text-slate-700 text-xs font-bold flex items-center gap-1.5"
            >
              <i className="bi bi-sliders2" aria-hidden="true"></i> Tuỳ chỉnh
            </button>
          </div>
        </div>

        <div className="card-soft py-3.5 px-2 grid grid-cols-3 gap-y-3 gap-x-1">
          {quickActions.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={item.action}
              className="press flex flex-col items-center justify-start gap-2 py-1 rounded-2xl border-0 bg-transparent min-w-0"
            >
              <span
                className={`icon-3d w-[52px] h-[52px] rounded-[18px] ${item.iconBg} text-white flex items-center justify-center text-[22px]`}
                style={{ "--glow": item.glow }}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true"></i>
              </span>
              <span className="text-[13px] font-semibold text-slate-800 text-center leading-tight w-full px-0.5">{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* [M5] Thẻ nhiệm vụ: viền trái theo trạng thái; vuốt ngang để đổi thẻ */}
      <div
        onTouchStart={(e) => (taskTouchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const startX = taskTouchX.current;
          taskTouchX.current = null;
          if (startX == null) return;
          const dx = e.changedTouches[0].clientX - startX;
          if (Math.abs(dx) < 40) return;
          const n = dynamicTaskList.length;
          setCurrentTaskIdx((prev) => (prev + (dx < 0 ? 1 : n - 1)) % n);
        }}
        className="card-soft px-4 pt-3.5 pb-1.5"
        style={{ borderLeftStyle: "solid", borderLeftWidth: 5, borderLeftColor: activeTask.isCompleted ? "#10b981" : "#0045ce" }}
      >
        <div key={currentTaskIdx} className="animate-slide-change">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap ${activeTask.tagBg}`}>
              {activeTask.isCompleted && <i className="bi bi-check2-circle" aria-hidden="true"></i>}
              {activeTask.tag}
            </span>
            <button
              type="button"
              onClick={() => onNavigate && onNavigate("streak")}
              aria-label={`Chuỗi ${streakCount} ngày, mở bảng xếp hạng`}
              className="press tap-target flex items-center gap-1 whitespace-nowrap text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200"
            >
              <i className="bi bi-fire text-amber-500" aria-hidden="true"></i> {streakCount}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <h3 className="text-[15px] font-bold text-slate-900 leading-snug m-0 flex-1 min-w-0 line-clamp-2">
              {activeTask.title}
            </h3>
            {activeTask.isCompleted ? (
              <span className="h-11 px-3 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1 shrink-0">
                <i className="bi bi-check2-all" aria-hidden="true"></i> Xong
              </span>
            ) : (
              <button
                type="button"
                onClick={handleTaskAction}
                className="press h-11 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 border-0 flex items-center gap-1 shrink-0"
              >
                Làm ngay <i className="bi bi-arrow-right-short text-base leading-none" aria-hidden="true"></i>
              </button>
            )}
          </div>
        </div>

        {dynamicTaskList.length > 1 && (
          <div className="flex justify-center items-center mt-1">
            {dynamicTaskList.map((_, i) => (
              <button
                type="button"
                key={i}
                onClick={() => setCurrentTaskIdx(i)}
                aria-label={`Nhiệm vụ ${i + 1}`}
                aria-current={currentTaskIdx === i}
                className="border-0 bg-transparent px-1 py-2.5 flex items-center"
              >
                <span className={`block h-1.5 rounded-full transition-all duration-200 ${currentTaskIdx === i ? "w-4 bg-blue-600" : "w-1.5 bg-slate-300"}`}></span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* [M4] Lịch học sắp tới */}
      <section>
        <div className="flex items-center justify-between gap-2 px-1 mb-2">
          <h3 className="section-title">Lịch học sắp tới</h3>
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            className="press h-10 -mr-1 px-1 text-[#0045ce] text-[13px] font-bold border-0 bg-transparent flex items-center gap-0.5"
          >
            Xem tất cả <i className="bi bi-chevron-right text-xs" aria-hidden="true"></i>
          </button>
        </div>

        {upcomingClasses.length === 0 ? (
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            className="press card-soft w-full p-4 text-center text-[13px] font-semibold text-slate-500 flex items-center justify-center gap-2"
          >
            <i className="bi bi-calendar-plus text-[#0045ce]" aria-hidden="true"></i> Chưa có lịch. Thêm lịch học
          </button>
        ) : (
          <div className="flex flex-col gap-2.5">
            {upcomingClasses.map((c) => {
              const accent = c.category === "exam" ? "#d97706" : c.category === "online" ? "#7c3aed" : "#0045ce";
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setShowScheduleModal(true)}
                  className="press card-soft w-full text-start p-3 flex items-stretch gap-3"
                >
                  <span className="w-[64px] shrink-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[11px] font-semibold text-slate-500">Tiết</span>
                    <span className="text-[15px] font-bold text-slate-900 leading-tight">{periodLabel(c.period) || "—"}</span>
                    {c.time && <span className="text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">{String(c.time).split("-")[0].trim()}</span>}
                  </span>
                  <span className="w-[3px] rounded-full shrink-0" style={{ backgroundColor: accent }} aria-hidden="true"></span>
                  <span className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold rounded-lg px-2 py-0.5 bg-slate-100 text-slate-700">
                      <i className="bi bi-calendar-event" aria-hidden="true"></i> {formatDayLabel(c.date)}
                      {c.category === "exam" && <span className="text-amber-700"> · Thi</span>}
                    </span>
                    <span className="block text-[15px] font-bold text-slate-900 mt-1 truncate">{c.title}</span>
                    <span className="block text-xs text-slate-500 truncate">
                      {[c.room && (/^\s*phòng/i.test(c.room) ? c.room : `Phòng ${c.room}`), c.teacher].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* [M3] Bảng tất cả chức năng / tuỳ chỉnh */}
      {actionSheet && (
        <div
          className="backdrop-enter fixed inset-0 z-[60] bg-slate-900/50 flex items-end"
          onClick={() => setActionSheet(null)}
        >
          <div
            role="dialog"
            aria-label={actionSheet === "edit" ? "Tuỳ chỉnh chức năng" : "Tất cả chức năng"}
            className="sheet-enter w-full bg-white rounded-t-[28px] px-4 pt-2 shadow-2xl"
            style={{ paddingBottom: "calc(var(--sab, 0px) + 16px)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-3" aria-hidden="true"></div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="section-title">{actionSheet === "edit" ? "Chọn tối đa 6 chức năng" : "Tất cả chức năng"}</h3>
              {actionSheet === "edit" ? (
                <button
                  type="button"
                  onClick={saveShortcuts}
                  disabled={draftShortcuts.length === 0}
                  className="press h-10 px-4 rounded-xl bg-[#0045ce] text-white text-sm font-bold border-0"
                >
                  Xong ({draftShortcuts.length}/6)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openEditShortcuts}
                  className="press h-10 px-3 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold border-0 flex items-center gap-1.5"
                >
                  <i className="bi bi-sliders2" aria-hidden="true"></i> Tuỳ chỉnh
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-y-3 gap-x-1 pb-2">
              {ALL_ACTIONS.map((item) => {
                const picked = draftShortcuts.includes(item.id);
                const isEdit = actionSheet === "edit";
                return (
                  <button
                    type="button"
                    key={item.id}
                    aria-pressed={isEdit ? picked : undefined}
                    onClick={() => {
                      if (isEdit) return toggleDraft(item.id);
                      setActionSheet(null);
                      item.action();
                    }}
                    className={`press relative flex flex-col items-center gap-2 py-2 rounded-2xl border-0 ${
                      isEdit && picked ? "bg-blue-50" : "bg-transparent"
                    } ${isEdit && !picked && draftShortcuts.length >= 6 ? "opacity-40" : ""}`}
                  >
                    <span
                      className={`icon-3d w-[52px] h-[52px] rounded-[18px] ${item.iconBg} text-white flex items-center justify-center text-[22px]`}
                      style={{ "--glow": item.glow }}
                    >
                      <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    </span>
                    <span className="text-[13px] font-semibold text-slate-800">{item.label}</span>
                    {isEdit && (
                      <span
                        className={`absolute top-1 right-3 w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                          picked ? "bg-[#0045ce] text-white" : "bg-white border border-slate-300 text-transparent"
                        }`}
                        aria-hidden="true"
                      >
                        <i className="bi bi-check-lg"></i>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomeSection;