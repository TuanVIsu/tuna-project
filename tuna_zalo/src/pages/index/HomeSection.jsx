// src/pages/index/HomeSection.jsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { AcademicSurveyModal } from "../../components/AcademicSurveyModal";
import { ScheduleModal } from "../../components/ScheduleModal";
import { LibraryModal } from "../../components/LibraryModal";

import { API_BASE } from "../../config";
import { getDaily, setDaily } from "../../services/dailyProgress";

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

  const quickActions = [
    { label: "Lịch học", icon: "bi-calendar3", iconBg: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/20", action: () => setShowScheduleModal(true) },
    { label: "Xếp hạng", icon: "bi-trophy-fill", iconBg: "bg-gradient-to-br from-amber-400 to-yellow-600 text-white shadow-amber-500/20", action: () => onNavigate && onNavigate("streak") },
    { label: "Lịch trình", icon: "bi-calendar-week-fill", iconBg: "bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sky-500/20", action: () => onNavigate && onNavigate("timeline") },
    { label: "Thư viện", icon: "bi-collection-play-fill", iconBg: "bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-cyan-500/20", action: () => setShowLibraryModal(true) },
    { label: "Bài tập", icon: "bi-journal-check", iconBg: "bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-blue-500/20", action: () => onNavigate && onNavigate("tasks") },
    { label: "Khảo sát", icon: "bi-mortarboard-fill", iconBg: "bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-violet-500/20", action: () => setShowSurveyModal(true) },
  ];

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

      {/* 1. Lộ trình học tập — 1 dòng */}
      <div className="rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-slate-900 pl-4 pr-1.5 py-1.5 text-white shadow-md shadow-blue-900/15 flex items-center gap-2">
        <i className="bi bi-signpost-split text-blue-200 shrink-0" aria-hidden="true"></i>
        <h2 className="text-[14px] font-bold text-white m-0 truncate min-w-0 flex-1">
          {academicProfile?.major || "Hệ Thống Thông Tin"}
        </h2>
        <span className="text-xs text-blue-100/90 whitespace-nowrap shrink-0">
          N{academicProfile?.year || 1} · HK{academicProfile?.semester || 1}
        </span>
        <button
          type="button"
          onClick={() => setShowSurveyModal(true)}
          aria-label="Đổi lộ trình học tập"
          className="press h-11 px-3 rounded-xl bg-white/10 text-white text-xs font-bold border-0 shrink-0 flex items-center gap-1"
        >
          <i className="bi bi-sliders text-amber-300" aria-hidden="true"></i>
          Đổi
        </button>
      </div>

      {/* 2. Tiện ích: 6 chức năng, 1 màn, không cần vuốt */}
      <div className="bg-white py-3 px-2 rounded-3xl border border-slate-200/80 shadow-xs grid grid-cols-3 gap-y-2 gap-x-1">
        {quickActions.map((item) => (
          <button
            type="button"
            key={item.label}
            onClick={item.action}
            className="press flex flex-col items-center justify-center gap-1.5 py-1.5 rounded-2xl border-0 bg-transparent min-w-0"
          >
            <span className={`w-11 h-11 rounded-2xl ${item.iconBg} flex items-center justify-center text-base shadow-md`}>
              <i className={`bi ${item.icon}`} aria-hidden="true"></i>
            </span>
            <span className="text-xs font-bold text-slate-800 text-center truncate w-full px-0.5">{item.label}</span>
          </button>
        ))}
      </div>

      {/* 3. Thẻ nhiệm vụ: nhãn + tiêu đề + nút; vuốt ngang để đổi thẻ */}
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
        className="bg-white rounded-3xl px-4 pt-3.5 pb-1.5 shadow-xs border border-slate-200/80"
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

      {/* 4. Lịch trình hôm nay */}
      <div className="bg-white rounded-3xl p-4 shadow-xs border border-slate-200/80">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-slate-900 text-[14px] m-0">Hôm nay</h3>

          <button
            type="button"
            onClick={() => onNavigate && onNavigate("timeline")}
            className="press h-11 -my-3 -mr-2 px-2 text-blue-700 text-xs font-bold border-0 bg-transparent flex items-center gap-0.5"
          >
            Cả tuần <i className="bi bi-chevron-right text-[11px]" aria-hidden="true"></i>
          </button>
        </div>

        {isTimelineLoading && todaySchedules.length === 0 ? (
          <div className="py-6 text-center text-xs font-bold text-slate-500">
            <span className="spinner-border spinner-border-sm text-blue-600 me-2"></span>
            Đang tải…
          </div>
        ) : todaySchedules.length === 0 ? (
          <p className="m-0 py-3 text-center text-xs font-semibold text-slate-500 bg-slate-50 rounded-2xl">
            <i className="bi bi-calendar-check me-1.5" aria-hidden="true"></i>Không có ca học
          </p>
        ) : (
          <div className="space-y-2.5">
            {todaySchedules.map((item) => (
              <div
                key={item.id}
                onClick={item.action}
                className={`border-l-[4px] ${item.borderLeft} bg-slate-50/80 hover:bg-slate-100/90 rounded-r-2xl p-3 transition-all cursor-pointer flex items-center justify-between border border-slate-100 active:scale-[0.99]`}
              >
                <div className="overflow-hidden pr-2 min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-900 leading-tight m-0 truncate break-words">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 font-semibold m-0 flex items-center gap-1 truncate">
                    <i className="bi bi-clock"></i> {item.time}
                  </p>
                </div>
                <span className={`px-2.5 py-0.5 text-[11px] font-extrabold rounded-full shrink-0 ${item.badgeStyle}`}>
                  {item.badge}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default HomeSection;