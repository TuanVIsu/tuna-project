// src/pages/index/HomeSection.jsx
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { AcademicSurveyModal } from "../../components/AcademicSurveyModal";
import { ScheduleModal, makeupText } from "../../components/ScheduleModal";
import { LibraryModal } from "../../components/LibraryModal";

import { API_BASE, getAuthToken } from "../../config";
import { getDaily, setDaily } from "../../services/dailyProgress";
import { useBackLayer } from "../../services/backStack";
import { fetchStudyRecommendations } from "../../services/aiService";
import { PageHero, HeroButton, EmptyPath } from "../../components/PageHero";

export const HomeSection = ({ currentUser, onNavigate }) => {
  const [academicProfile, setAcademicProfile] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [dbTimelinesToday, setDbTimelinesToday] = useState([]);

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
      } else if (currentUser && getDaily("tuna_survey_asked") !== "true") {
        // [UX-SV1] Khảo sát chỉ tự bật một lần cho mỗi tài khoản; bỏ qua thì Trang chủ còn thẻ nhắc
        setDaily("tuna_survey_asked", "true");
        setShowSurveyModal(true);
      }

      // [SC1] Không còn lịch lưu (hồ sơ chờ duyệt / đổi lớp) -> xóa luôn lịch đang hiện, không giữ lịch lớp cũ
      const savedSchedules = localStorage.getItem("user_custom_schedules");
      setSchedules(savedSchedules && savedSchedules !== "undefined" ? JSON.parse(savedSchedules) : []);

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
    // [SC1] Thời khóa biểu cập nhật lịch lưu trong máy (mở từ Trang chủ / Admin vừa duyệt) -> nạp lại ngay
    window.addEventListener("storage", loadStoredData);
    return () => window.removeEventListener("storage", loadStoredData);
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
    }
  }, [todayStr, myUserId]);

  useEffect(() => {
    fetchTodayTimeline();
  }, [fetchTodayTimeline]);

  // [RB-5] Trọng tâm hôm nay do hệ luật ở server chọn (sắp thi, tỉ lệ đúng thấp, có tiết hôm nay…).
  // Môn đã chọn giữ nguyên cả ngày để bài hằng ngày bên Bài tập không đổi môn giữa chừng; chỉ cập nhật cảnh báo gấp.
  const focusKey = `tuna_today_focus_${todayStr}`;
  const [focus, setFocus] = useState(() => {
    try {
      return JSON.parse(getDaily(focusKey) || "null");
    } catch {
      return null;
    }
  });
  useEffect(() => {
    const subjects = (academicProfile?.subjects || []).filter((s) => s && String(s).trim() !== "" && String(s) !== "undefined");
    // [ST1] Chưa làm khảo sát vẫn gợi ý được: server lấy môn từ thời khóa biểu
    if (!myUserId || !getAuthToken()) return undefined;
    let cancelled = false;
    fetchStudyRecommendations({ subjects, targetGoal: academicProfile?.targetGoal })
      .then((r) => {
        if (cancelled || !r?.focus) return;
        let saved = null;
        try {
          saved = JSON.parse(getDaily(focusKey) || "null");
        } catch {}
        const next = saved?.quiz || saved?.flashcard ? { ...saved, urgent: r.focus.urgent || null } : r.focus;
        setDaily(focusKey, JSON.stringify(next));
        setFocus(next);
      })
      .catch(() => {}); // không có gợi ý -> dùng thứ tự môn trong hồ sơ như trước
    return () => {
      cancelled = true;
    };
  }, [academicProfile, myUserId, focusKey]);

  // [RB-5] Nhiệm vụ 3 chỉ xong khi sinh viên thật sự mở Tài liệu hôm nay (trước đây luôn tính là xong)
  const docsKey = `daily_docs_opened_${todayStr}`;
  const [docsOpened, setDocsOpened] = useState(() => getDaily(docsKey) === "true");
  useEffect(() => {
    const sync = () => setDocsOpened(getDaily(docsKey) === "true");
    window.addEventListener("tuna_docs_opened", sync);
    return () => window.removeEventListener("tuna_docs_opened", sync);
  }, [docsKey]);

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
    // [FL1] Lật thẻ chỉ xong khi có dấu LẬT THẺ; trước đây cả dấu trắc nghiệm (keyQuiz1, keyGeneral) cũng được tính
    // nên nộp trắc nghiệm xong là thẻ "Lật thẻ" cũng báo hoàn thành
    return getDaily(keyFlash1) === "true" || getDaily(keyFlash2) === "true";
  }, [todayStr]);

  const dynamicTaskList = useMemo(() => {
    const rawSubjects = academicProfile?.subjects || [];
    const subjects = rawSubjects.filter(
      (s) => s && String(s).trim() !== "" && String(s) !== "undefined"
    );

    const fallbackSub = "Xây dựng và triển khai TMĐT";
    const sub1 = focus?.quiz?.subject || subjects[0] || fallbackSub;
    const sub2 = focus?.flashcard?.subject || subjects.find((x) => x !== sub1) || sub1;
    const sub3 = subjects.find((x) => x !== sub1 && x !== sub2) || sub1;
    const why1 = focus?.urgent?.reason || (focus?.quiz?.subject === sub1 ? focus.quiz.reason : "");
    const why2 = focus?.flashcard?.subject === sub2 ? focus.flashcard.reason : "";

    const isQuizDone = checkTaskCompletion(sub1, "quiz");
    const isFlashDone = checkTaskCompletion(sub2, "flash");

    const paceTime = academicProfile?.dailyPace || 15;

    return [
      {
        id: "daily_task_1",
        tag: "Trắc nghiệm",
        time: `${paceTime} phút`,
        title: sub1,
        why: isQuizDone ? "" : why1,
        current: isQuizDone ? 1 : 0,
        total: 1,
        isCompleted: isQuizDone,
        actionTarget: isQuizDone ? "done" : "tasks",
      },
      {
        id: "daily_task_2",
        tag: "Thẻ ghi nhớ",
        time: "",
        title: sub2,
        why: isFlashDone ? "" : why2,
        current: isFlashDone ? 1 : 0,
        total: 1,
        isCompleted: isFlashDone,
        actionTarget: isFlashDone ? "done" : "tasks",
      },
      {
        id: "daily_task_3",
        tag: "Đọc tài liệu",
        time: "",
        title: sub3,
        current: docsOpened ? 1 : 0,
        total: 1,
        isCompleted: docsOpened,
        actionTarget: docsOpened ? "done" : "docs",
      },
    ];
  }, [academicProfile, checkTaskCompletion, focus, docsOpened]);

  const activeTask = dynamicTaskList[currentTaskIdx] || dynamicTaskList[0];

  const handleTaskAction = () => {
    if (activeTask.actionTarget === "survey") setShowSurveyModal(true);
    else if (activeTask.actionTarget === "tasks") onNavigate && onNavigate("tasks");
    else if (activeTask.actionTarget === "docs") onNavigate && onNavigate("docs"); // Tài liệu tự đánh dấu đã mở
  };

  // [M3] Danh mục đủ 9 chức năng; Trang chủ hiện 6 mục do sinh viên tự chọn
  const ALL_ACTIONS = [
    { id: "schedule", label: "Lịch học", icon: "bi-calendar3", tileBg: "#ecfdf5", tileFg: "#047857", action: () => setShowScheduleModal(true) },
    { id: "timeline", label: "Lịch trình", icon: "bi-calendar-week-fill", tileBg: "#eef2ff", tileFg: "#4338ca", action: () => onNavigate && onNavigate("timeline") },
    { id: "library", label: "Thư viện", icon: "bi-collection-play-fill", tileBg: "#ecfeff", tileFg: "#0e7490", action: () => setShowLibraryModal(true) },
    { id: "ranking", label: "Xếp hạng", icon: "bi-trophy-fill", tileBg: "#fff7ed", tileFg: "#c2410c", action: () => onNavigate && onNavigate("streak") },
    { id: "tasks", label: "Bài tập", icon: "bi-journal-check", tileBg: "#eff6ff", tileFg: "#0045ce", action: () => onNavigate && onNavigate("tasks") },
    { id: "progress", label: "Tiến độ", icon: "bi-graph-up", tileBg: "#fdf2f8", tileFg: "#be185d", action: () => onNavigate && onNavigate("progress") },
    { id: "survey", label: "Khảo sát", icon: "bi-mortarboard-fill", tileBg: "#faf5ff", tileFg: "#7e22ce", action: () => setShowSurveyModal(true) },
    { id: "aihub", label: "Hỏi AI", icon: "bi-stars", tileBg: "#fffbeb", tileFg: "#b45309", action: () => onNavigate && onNavigate("aihub") },
    { id: "community", label: "Cộng đồng", icon: "bi-chat-square-text-fill", tileBg: "#eff6ff", tileFg: "#1d4ed8", action: () => onNavigate && onNavigate("community") },
    { id: "profile", label: "Cài đặt", icon: "bi-gear-fill", tileBg: "#f1f5f9", tileFg: "#334155", action: () => onNavigate && onNavigate("profile") },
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
      .slice(0, 4);
  }, [schedules, todayStr]);

  // [NGHI1] Buổi nghỉ trong 7 ngày tới: nhắc ngay ở Trang chủ để không đến lớp nhầm
  const cancelledSoon = useMemo(() => {
    const limit = new Date();
    limit.setDate(limit.getDate() + 7);
    const last = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, "0")}-${String(limit.getDate()).padStart(2, "0")}`;
    return (schedules || [])
      .filter((x) => x?.cancelled && x.date >= todayStr && x.date <= last)
      .sort((x, y) => (x.date === y.date ? periodStart(x.period) - periodStart(y.period) : x.date < y.date ? -1 : 1))
      .slice(0, 3);
  }, [schedules, todayStr]);

  // [APP1] Lịch thi trong 14 ngày tới, gần nhất trước
  const examsSoon = useMemo(() => {
    const [y, m, d] = todayStr.split("-").map(Number);
    return (schedules || [])
      .filter((x) => x?.category === "exam" && !x.cancelled && x.date >= todayStr)
      .map((x) => {
        const [ey, em, ed] = x.date.split("-").map(Number);
        return { ...x, days: Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(y, m - 1, d)) / 86400000) };
      })
      .filter((x) => x.days <= 14)
      .sort((x, z) => x.days - z.days || periodStart(x.period) - periodStart(z.period))
      .slice(0, 3);
  }, [schedules, todayStr]);

  // [N2] Các điểm trên "Lộ trình hôm nay": ca học hôm nay + mục tự học, xếp theo giờ
  const toMinutes = (t) => {
    const m = String(t || "").match(/(\d{1,2})[:h](\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const todayPath = useMemo(() => {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const items = [];
    (schedules || [])
      .filter((x) => x && x.date === todayStr && !x.cancelled) // [NGHI1] buổi nghỉ không nằm trong lộ trình hôm nay
      .forEach((c) => {
        const [startT, endT] = String(c.time || "").split("-");
        const start = toMinutes(startT);
        const end = toMinutes(endT);
        items.push({
          key: `c_${c.id}`,
          time: startT ? startT.trim() : "",
          label: c.title,
          sub: c.room ? (/^\s*phòng/i.test(c.room) ? c.room : `Phòng ${c.room}`) : "",
          sort: start ?? 9999,
          done: end != null ? end <= nowMin : false,
          kind: "class",
        });
      });
    dbTimelinesToday.forEach((t) => {
      const timeText = t.time_slot || t.timeSlot || "";
      const start = toMinutes(timeText);
      items.push({
        key: `t_${t.id}`,
        time: timeText.split("-")[0].trim(),
        label: t.title || t.subject || "Tự học",
        sub: t.subject || "Tự học",
        sort: start ?? 9998,
        done: !!(t.isCompleted || t.is_completed || checkTaskCompletion(t.subject)),
        kind: "study",
      });
    });
    return items.sort((a, b) => a.sort - b.sort);
  }, [schedules, dbTimelinesToday, todayStr, checkTaskCompletion]);
  const nextIdx = todayPath.findIndex((x) => !x.done);
  const nextItem = nextIdx >= 0 ? todayPath[nextIdx] : null;
  const shownPath = todayPath.slice(0, 5);
  const lastDoneIdx = shownPath.reduce((acc, x, i) => (x.done ? i : acc), -1);

  // [N1] Báo tiến độ nhiệm vụ hôm nay cho vòng quanh avatar ở header
  useEffect(() => {
    const total = dynamicTaskList.length;
    const done = dynamicTaskList.filter((t) => t.isCompleted).length;
    window.dispatchEvent(new CustomEvent("tuna_daily_progress", { detail: { done, total } }));
  }, [dynamicTaskList]);

  // [N2] Lướt qua thẻ lộ trình thì hiện thanh thu gọn dính dưới header
  const pathCardRef = useRef(null);
  const [showMiniPath, setShowMiniPath] = useState(false);
  useEffect(() => {
    const el = pathCardRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const root = el.closest("main");
    const io = new IntersectionObserver(([entry]) => setShowMiniPath(!entry.isIntersecting), {
      root,
      threshold: 0,
      rootMargin: "-56px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const scrollToTop = () => pathCardRef.current?.closest("main")?.scrollTo({ top: 0, behavior: "smooth" });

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
    <div className="flex flex-col gap-3 pb-6 px-1">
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

      {/* [N2] Thanh thu gọn: hiện khi đã lướt qua thẻ lộ trình */}
      <div className="sticky top-0 z-30 h-0 -mb-3" aria-hidden={!showMiniPath}>
        <div className="mini-path absolute left-0 right-0 top-2" data-show={showMiniPath ? "true" : "false"}>
          <button
            type="button"
            onClick={scrollToTop}
            tabIndex={showMiniPath ? 0 : -1}
            className="press w-full card-soft px-3 py-2 flex items-center gap-2.5 text-start"
          >
            <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
              {(shownPath.length ? shownPath : [{ key: "e" }]).map((x, i) => (
                <span
                  key={x.key}
                  className={`w-2 h-2 rounded-full ${x.done ? "bg-[#0045ce]" : i === nextIdx ? "bg-amber-400" : "bg-slate-300"}`}
                />
              ))}
            </span>
            <span className="min-w-0 flex-1 text-[13px] leading-snug wrap-name">
              {nextItem ? (
                <>
                  <b className="text-slate-900">{nextItem.time || "Tiếp theo"}</b>
                  <span className="text-slate-600"> · {nextItem.label}</span>
                </>
              ) : (
                <span className="text-slate-600 font-semibold">{todayPath.length ? "Đã xong lộ trình hôm nay" : "Hôm nay trống lịch"}</span>
              )}
            </span>
            <i className="bi bi-arrow-up-short text-lg text-[#0045ce]" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <PageHero
        title={academicProfile?.major || currentUser?.faculty || "Chưa chọn ngành"}
        subtitle={academicProfile ? `Năm ${academicProfile.year || 1} · Học kỳ ${academicProfile.semester || 1}` : "Chưa có lộ trình học"}
        action={
          <HeroButton icon="bi-sliders" onClick={() => setShowSurveyModal(true)} aria-label="Đổi lộ trình học tập">
            {academicProfile ? "Đổi" : "Khảo sát"}
          </HeroButton>
        }
      />

      {/* [N2] Lộ trình hôm nay: các nút theo giờ, xong = xanh, sắp tới = cam */}
      <div ref={pathCardRef} className="hero-overlap card-soft px-4 pt-3.5 pb-3">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="section-title">Lộ trình hôm nay</h3>
          <button
            type="button"
            onClick={() => onNavigate && onNavigate("timeline")}
            className="press h-10 -mr-1 px-1.5 border-0 bg-transparent text-[13px] font-bold text-[#0045ce] flex items-center gap-0.5"
          >
            {todayPath.length > 0 ? `${todayPath.filter((x) => x.done).length}/${todayPath.length} xong` : "Lịch trình"}
            <i className="bi bi-chevron-right text-xs" aria-hidden="true"></i>
          </button>
        </div>

        {shownPath.length === 0 ? (
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            className="press w-full rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 py-3 text-[13px] font-semibold text-slate-600 flex items-center justify-center gap-2"
          >
            <i className="bi bi-calendar-plus text-[#0045ce]" aria-hidden="true"></i> Hôm nay trống lịch · Thêm lịch học
          </button>
        ) : (
          <>
            <div className="path-track" style={{ "--edge": "30px" }}>
              {(lastDoneIdx > 0 || nextIdx === -1) && (
                <span
                  className="path-fill"
                  style={{ width: `calc((100% - 60px) * ${(nextIdx === -1 ? shownPath.length : lastDoneIdx) / shownPath.length})` }}
                  aria-hidden="true"
                />
              )}
              {shownPath.map((x, i) => (
                <div key={x.key} className="w-[60px] flex flex-col items-center gap-1 min-w-0">
                  <span
                    className={`path-node ${x.done ? "is-done" : ""} ${i === nextIdx ? "is-next" : ""}`}
                    style={{ "--i": i }}
                    aria-hidden="true"
                  >
                    {x.done && <i className="bi bi-check-lg"></i>}
                  </span>
                  <span className={`text-[12px] font-bold ${i === nextIdx ? "text-amber-700" : "text-slate-700"}`}>{x.time || "—"}</span>
                  <span className="text-[12px] text-slate-500 w-full text-center leading-tight">{x.kind === "study" ? "Tự học" : "Lên lớp"}</span>
                </div>
              ))}
              {/* Nút đích: mũi tên/cờ cam như logo, sáng lên khi xong cả ngày */}
              <div className="w-[60px] flex flex-col items-center gap-1 min-w-0">
                <span
                  className={`path-node ${nextIdx === -1 ? "!border-amber-400 !bg-amber-400 !text-slate-900" : "!border-dashed"}`}
                  style={{ "--i": shownPath.length }}
                  aria-hidden="true"
                >
                  <i className="bi bi-flag-fill text-[12px]"></i>
                </span>
                <span className="text-[12px] font-bold text-slate-700">Đích</span>
                <span className="text-[12px] text-slate-500">{nextIdx === -1 ? "Xong!" : "Cuối ngày"}</span>
              </div>
            </div>
            {nextItem && (
              <p className="m-0 mt-2.5 pt-2.5 border-t border-slate-100 text-[14px] leading-snug text-slate-800 wrap-name">
                <span className="font-bold text-amber-700">Tiếp theo:</span> {nextItem.label}
                {nextItem.kind === "class" && nextItem.sub ? ` · ${nextItem.sub}` : ""}
              </p>
            )}
          </>
        )}
      </div>

      {cancelledSoon.length > 0 && (
        <button
          type="button"
          onClick={() => setShowScheduleModal(true)}
          className="press w-full text-start rounded-3xl border border-rose-200 bg-rose-50 px-4 py-3 flex gap-3 items-start"
        >
          <i className="bi bi-calendar-x-fill text-[20px] text-rose-700 mt-0.5" aria-hidden="true"></i>
          <span className="min-w-0 flex-1 flex flex-col gap-2">
            {cancelledSoon.map((c) => (
              <span key={c.id} className="block">
                <span className="block text-[14px] font-bold text-rose-900 leading-snug wrap-name">Nghỉ học: {c.title}</span>
                <span className="block text-[13px] text-rose-900 leading-snug">
                  {formatDayLabel(c.date)}, tiết {periodLabel(c.period)}
                </span>
                <span className="block text-[13px] text-slate-700 leading-snug wrap-name">
                  {c.makeup ? `Học bù: ${makeupText(c.makeup)}` : "Lịch bù sẽ báo sau"}
                </span>
              </span>
            ))}
          </span>
        </button>
      )}

      {/* [APP1] Sắp thi: còn mấy ngày, giờ và phòng; chạm để mở thời khóa biểu */}
      {examsSoon.length > 0 && (
        <button
          type="button"
          onClick={() => setShowScheduleModal(true)}
          className="press w-full text-start rounded-3xl border bg-amber-50 px-4 py-3 flex flex-col gap-2.5"
          style={{ "--bs-border-color": "#fcd34d" }}
        >
          <span className="text-[15px] font-bold text-amber-900 leading-snug">Sắp thi</span>
          {examsSoon.map((x) => (
            <span key={x.id} className="w-full flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[14px] font-bold text-slate-900 leading-snug wrap-name">{x.title}</span>
                <span className="block text-[13px] text-slate-700 leading-snug">
                  {[x.date.split("-").reverse().slice(0, 2).join("/"), /\d[:h]\d/.test(x.time || "") ? x.time.split("-")[0].trim() : `Tiết ${periodLabel(x.period)}`, /^\s*phòng/i.test(x.room || "") ? x.room : `Phòng ${x.room}`].join(", ")}
                </span>
              </span>
              <span className={`shrink-0 px-2.5 py-1 rounded-full text-[13px] font-bold whitespace-nowrap ${x.days <= 1 ? "bg-rose-600 text-white" : "bg-white text-amber-900 border border-amber-300"}`}>
                {x.days === 0 ? "Hôm nay" : x.days === 1 ? "Ngày mai" : `Còn ${x.days} ngày`}
              </span>
            </span>
          ))}
        </button>
      )}

      {/* [UX-SV1] Chưa làm khảo sát: một thẻ nhắc, không bật hộp thoại lại */}
      {!academicProfile && (
        <div className="card-soft p-4 flex flex-col gap-3">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900 m-0">Tạo lộ trình học của bạn</h3>
            <p className="text-[13px] text-slate-600 m-0 mt-1">Trả lời 3 bước ngắn để nhận bài tập đúng môn.</p>
          </div>
          <button type="button" onClick={() => setShowSurveyModal(true)} className="press btn-accent w-full">
            Làm khảo sát
          </button>
        </div>
      )}

      {/* [N3] Chức năng */}
      <section className="mt-1">
        <div className="flex items-center justify-between gap-2 px-1 mb-2">
          <h3 className="section-title">Chức năng</h3>
          <button
            type="button"
            onClick={() => setActionSheet("all")}
            className="press h-10 -mr-1 px-1.5 border-0 bg-transparent text-[13px] font-bold text-[#0045ce] flex items-center gap-0.5"
          >
            Tất cả <i className="bi bi-chevron-right text-xs" aria-hidden="true"></i>
          </button>
        </div>

        <div className="card-soft relative py-3.5 px-2 grid grid-cols-3 gap-y-3 gap-x-1">
          {quickActions.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={item.action}
              className="press flex flex-col items-center justify-start gap-2 py-1 rounded-2xl border-0 bg-transparent min-w-0"
            >
              <span className="tile-soft" style={{ "--tile-bg": item.tileBg, "--tile-fg": item.tileFg, "--tile-ring": `${item.tileFg}22` }}>
                <i className={`bi ${item.icon}`} aria-hidden="true"></i>
              </span>
              <span className="text-[13px] font-semibold text-slate-800 text-center leading-tight w-full px-0.5">{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={openEditShortcuts}
            aria-label="Tuỳ chỉnh chức năng hiển thị"
            className="press absolute -top-2 -right-1 w-11 h-11 rounded-full border-0 bg-transparent flex items-center justify-center"
          >
            <span className="w-7 h-7 rounded-full bg-white border border-slate-200 text-slate-600 flex items-center justify-center text-xs shadow-xs">
              <i className="bi bi-pencil-fill" aria-hidden="true"></i>
            </span>
          </button>
        </div>
      </section>

      {/* [M5] Thẻ nhiệm vụ: viền trái theo trạng thái; vuốt ngang để đổi thẻ */}
      {academicProfile && <div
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
            <span className="text-[13px] font-bold text-[#0045ce]">
              Nhiệm vụ {currentTaskIdx + 1}/{dynamicTaskList.length}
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

          <h3 className="text-[16px] font-bold text-slate-900 leading-snug m-0 wrap-name">{activeTask.title}</h3>
          <p className="mt-1 mb-3 text-[13px] text-slate-600">
            {activeTask.tag}{activeTask.time ? ` · ${activeTask.time}` : ""}
          </p>
          {activeTask.isCompleted ? (
            <span className="h-11 w-full rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-[13px] font-bold flex items-center justify-center gap-1">
              <i className="bi bi-check2-all" aria-hidden="true"></i> Đã xong hôm nay
            </span>
          ) : (
            <button type="button" onClick={handleTaskAction} className="press btn-accent w-full">
              Làm ngay <i className="bi bi-arrow-right-short text-base leading-none" aria-hidden="true"></i>
            </button>
          )}
          {activeTask.why && (
            <details className="more-info">
              <summary>
                Vì sao học môn này? <i className="bi bi-chevron-down text-xs" aria-hidden="true"></i>
              </summary>
              <p className="m-0 pb-1 text-[13px] leading-snug text-slate-600">{activeTask.why}</p>
            </details>
          )}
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
                className="border-0 bg-transparent min-w-[40px] py-2.5 flex items-center justify-center"
              >
                <span className={`block h-1.5 rounded-full transition-all duration-200 ${currentTaskIdx === i ? "w-4 bg-blue-600" : "w-1.5 bg-slate-300"}`}></span>
              </button>
            ))}
          </div>
        )}
      </div>}

      {/* [N4] Sắp tới: trục dọc chia theo ngày */}
      <section>
        <div className="flex items-center justify-between gap-2 px-1 mb-2">
          <h3 className="section-title">Sắp tới</h3>
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            className="press h-10 -mr-1 px-1.5 border-0 bg-transparent text-[13px] font-bold text-[#0045ce] flex items-center gap-0.5"
          >
            Lịch học <i className="bi bi-chevron-right text-xs" aria-hidden="true"></i>
          </button>
        </div>

        {upcomingClasses.length === 0 ? (
          <div className="card-soft py-4 flex flex-col items-center gap-2">
            <EmptyPath />
            <p className="m-0 text-[13px] text-slate-500">Chưa có ca học nào sắp tới</p>
          </div>
        ) : (
          <div className="card-soft px-3 py-2">
            {Object.entries(
              upcomingClasses.reduce((acc, c) => {
                (acc[c.date] = acc[c.date] || []).push(c);
                return acc;
              }, {})
            ).map(([date, list]) => (
              <div key={date} className="py-1.5">
                <p className="m-0 mb-1 text-xs font-bold text-slate-500">{formatDayLabel(date)}</p>
                <div className="rail">
                  {list.map((c) => {
                    const accent = c.cancelled ? "#e11d48" : c.category === "exam" ? "#f59e0b" : c.category === "online" ? "#7c3aed" : "#0045ce";
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => setShowScheduleModal(true)}
                        className="press relative w-full text-start border-0 bg-transparent py-2 flex items-baseline gap-3"
                      >
                        <span className="rail-node" style={{ "--node": accent }} aria-hidden="true" />
                        <span className="w-[42px] shrink-0 text-[13px] font-bold text-slate-900">
                          {String(c.time || "").split("-")[0].trim() || "—"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold text-slate-900 leading-snug wrap-name">
                            <span className={c.cancelled ? "line-through text-slate-500" : ""}>{c.title}</span>
                            {c.cancelled && <span className="chip-tuna ms-1.5 !bg-rose-600 !text-white">Nghỉ</span>}
                            {c.makeupFor && !c.cancelled && <span className="chip-tuna ms-1.5 !bg-violet-50 !text-violet-800">Học bù</span>}
                            {c.category === "exam" && <span className="chip-tuna ms-1.5 !bg-amber-50 !text-amber-800">Thi</span>}
                          </span>
                          <span className="block text-xs text-slate-500 mt-0.5">
                            Tiết {periodLabel(c.period) || "—"}
                            {c.room ? ` · ${/^\s*phòng/i.test(c.room) ? c.room : `Phòng ${c.room}`}` : ""}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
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
              <h3 className="section-title">{actionSheet === "edit" ? "Chọn tối đa 6 lối tắt" : "Tất cả chức năng"}</h3>
              {actionSheet === "edit" ? (
                <button
                  type="button"
                  onClick={saveShortcuts}
                  disabled={draftShortcuts.length === 0}
                  className="press btn-tuna !h-10"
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
                    <span className="tile-soft" style={{ "--tile-bg": item.tileBg, "--tile-fg": item.tileFg, "--tile-ring": `${item.tileFg}22` }}>
                      <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    </span>
                    <span className="text-[13px] font-semibold text-slate-800">{item.label}</span>
                    {isEdit && (
                      <span
                        className={`absolute top-1 right-3 w-5 h-5 rounded-full flex items-center justify-center text-[12px] ${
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