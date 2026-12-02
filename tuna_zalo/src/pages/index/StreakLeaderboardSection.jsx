// src/pages/index/StreakLeaderboardSection.jsx
import React, { useState, useEffect, useMemo, useCallback } from "react";

import { API_BASE } from "../../config";
const DEFAULT_AVATAR = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=128&q=80";

export const StreakLeaderboardSection = ({ onBack, currentUser }) => {
  const [activeTab, setActiveTab] = useState("streak");

  // Lấy toàn bộ định danh để so khớp chính xác với dòng của mình trên BXH
  const myIdentifiers = useMemo(() => {
    let id = "";
    let code = "";
    let email = "";
    let name = "";

    try {
      const savedUser = JSON.parse(
        localStorage.getItem("user") || 
        localStorage.getItem("user_info") || 
        localStorage.getItem("tuna_current_user") || 
        "{}"
      );
      id = String(savedUser.id || "");
      code = String(savedUser.student_code || savedUser.studentCode || "").toLowerCase().trim();
      email = String(savedUser.email || "").toLowerCase().trim();
      name = String(savedUser.name || "").toLowerCase().trim();
    } catch (e) {}

    if (currentUser) {
      if (currentUser.id) id = String(currentUser.id);
      if (currentUser.student_code) code = String(currentUser.student_code).toLowerCase().trim();
      if (currentUser.email) email = String(currentUser.email).toLowerCase().trim();
      if (currentUser.name) name = String(currentUser.name).toLowerCase().trim();
    }

    const savedId = localStorage.getItem("tuna_user_id");
    if (savedId && /^\d+$/.test(savedId)) id = String(savedId);

    return { id, code, email, name };
  }, [currentUser]);

  // Khởi tạo trạng thái thực tế từ cache
  const [streakData, setStreakData] = useState(() => {
    const cachedXp = Number(localStorage.getItem("user_study_xp"));
    const cachedStreak = Number(localStorage.getItem("user_current_streak"));
    return {
      current_streak: !isNaN(cachedStreak) ? cachedStreak : 0,
      longest_streak: !isNaN(cachedStreak) ? cachedStreak : 0,
      xp_points: !isNaN(cachedXp) ? cachedXp : 0,
      streak_freeze: 0,
      activeDays: [],
    };
  });

  const [leaderboard, setLeaderboard] = useState([]);
  // [H3] Hạng của chính mình do server tính (có cả khi ngoài top 50 hoặc chưa có XP)
  const [myRank, setMyRank] = useState(null);
  const [loading, setLoading] = useState(false);

  // Nạp dữ liệu thời gian thực từ CSDL
  const fetchDbData = useCallback(async () => {
    setLoading(true);
    try {
      const queryId = myIdentifiers.id || myIdentifiers.code || myIdentifiers.email;

      const [lbRes, streakRes] = await Promise.all([
        fetch(`${API_BASE}/leaderboard`).catch(() => null),
        queryId ? fetch(`${API_BASE}/streak/${encodeURIComponent(queryId)}`).catch(() => null) : null
      ]);

      if (lbRes && lbRes.ok) {
        const lbJson = await lbRes.json();
        if (lbJson.success && Array.isArray(lbJson.leaderboard)) {
          setLeaderboard(lbJson.leaderboard);
          setMyRank(lbJson.me || null);
        }
      }

      if (streakRes && streakRes.ok) {
        const sJson = await streakRes.json();
        if (sJson.success) {
          const remoteStreak = Number(sJson.current_streak) || 0;
          const remoteLongest = Number(sJson.longest_streak) || remoteStreak;
          const remoteXp = Number(sJson.xp_points) || 0;
          const remoteFreeze = Number(sJson.streak_freeze) || 0;
          const remoteDays = Array.isArray(sJson.activeDays) ? sJson.activeDays : [];

          setStreakData({
            current_streak: remoteStreak,
            longest_streak: Math.max(remoteLongest, remoteStreak),
            xp_points: remoteXp,
            streak_freeze: remoteFreeze,
            activeDays: remoteDays,
          });

          localStorage.setItem("user_current_streak", String(remoteStreak));
          localStorage.setItem("user_study_xp", String(remoteXp));
        }
      }
    } catch (e) {
      console.error("Lỗi nạp dữ liệu Streak & BXH:", e);
    } finally {
      setLoading(false);
    }
  }, [myIdentifiers]);

  useEffect(() => {
    fetchDbData();
    const handleSync = () => fetchDbData();
    window.addEventListener("tuna_study_task_completed", handleSync);
    return () => window.removeEventListener("tuna_study_task_completed", handleSync);
  }, [fetchDbData]);

  const formatLocalDate = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  // Tính 7 ngày gần nhất dựa trên activeDays
  const last7Days = useMemo(() => {
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date();
      const diffFromToday = 6 - idx;
      d.setDate(d.getDate() - diffFromToday);
      const str = formatLocalDate(d);
      const dayLabel = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][d.getDay()];
      const isToday = diffFromToday === 0;
      const isDone = Boolean(streakData.activeDays && streakData.activeDays.includes(str));

      return { str, dayLabel, isToday, isDone };
    });
  }, [streakData.activeDays]);

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC] pb-24 max-w-lg mx-auto w-full">
      {/* 1. Header Toolbar */}
      <div className="bg-gradient-to-r from-amber-500 via-orange-600 to-indigo-700 text-white px-4 py-3.5 shadow-sm flex items-center justify-between mb-3 rounded-b-3xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="tap-target w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center border-0 cursor-pointer active:scale-95 transition shrink-0"
            aria-label="Quay lại" title="Quay lại"
          >
            <i className="bi bi-arrow-left text-base font-bold"></i>
          </button>
          <div>
            <h2 className="text-base font-black m-0 leading-tight">Thành Tích & Xếp Hạng</h2>
            <span className="text-xs text-amber-100 font-medium">
              Dữ liệu học tập thực tế từ hệ thống
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={fetchDbData}
          className="tap-target w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center border-0 cursor-pointer active:scale-90 transition shadow-xs disabled:opacity-50 shrink-0"
          aria-label="Làm mới dữ liệu từ CSDL" title="Làm mới dữ liệu từ CSDL"
        >
          <i className={`bi bi-arrow-clockwise text-base ${loading ? "animate-spin text-amber-200" : ""}`}></i>
        </button>
      </div>

      {/* 2. Thanh chuyển Tab */}
      <div className="px-3.5 mb-3.5">
        <div className="bg-slate-200/70 p-1 rounded-2xl flex gap-1 shadow-inner border border-slate-200/60">
          <button
            type="button"
            onClick={() => setActiveTab("streak")}
            className={`flex-1 py-2 rounded-xl text-xs font-black transition border-0 cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === "streak"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900 bg-transparent"
            }`}
          >
            <i className="bi bi-fire text-amber-500 text-sm"></i>
            <span>Chuỗi Streak</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("leaderboard")}
            className={`flex-1 py-2 rounded-xl text-xs font-black transition border-0 cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === "leaderboard"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900 bg-transparent"
            }`}
          >
            <i className="bi bi-trophy-fill text-amber-500 text-sm"></i>
            <span>Bảng Xếp Hạng</span>
          </button>
        </div>
      </div>

      {/* 3. Tab Chuỗi Streak */}
      {activeTab === "streak" && (
        <div className="px-3.5 space-y-3.5">
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs text-center relative overflow-hidden">
            <div className="w-20 h-20 rounded-3xl bg-amber-50/80 text-amber-500 border border-amber-200/80 flex items-center justify-center text-4xl mx-auto shadow-inner mb-3">
              🔥
            </div>
            <h3 className="text-2xl font-black text-slate-900 m-0 tracking-tight">
              {streakData.current_streak} Ngày Liên Tiếp
            </h3>
            <p className="text-xs text-slate-500 font-semibold m-0 mt-1 max-w-xs mx-auto leading-relaxed">
              {streakData.current_streak > 0
                ? "Bạn đang giữ vững nhịp độ ôn luyện mỗi ngày cùng TUNA."
                : "Hoàn thành bài tập trắc nghiệm hôm nay để bắt đầu chuỗi ngọn lửa!"}
            </p>
          </div>

          {/* Lịch sử 7 ngày */}
          <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex justify-between items-center mb-3">
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
                Nhật ký 7 ngày gần nhất
              </span>
              <span className="text-xs text-amber-600 font-black bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                {streakData.xp_points} XP Tích Lũy
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center">
              {last7Days.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500">{d.dayLabel}</span>
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center text-sm font-black border transition ${
                      d.isDone
                        ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white border-amber-500 shadow-sm"
                        : d.isToday
                        ? "bg-white text-slate-500 border-amber-400 border-dashed"
                        : "bg-slate-100 text-slate-300 border-transparent"
                    }`}
                  >
                    {d.isDone ? "🔥" : d.isToday ? "•" : ""}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {d.str.slice(8, 10)}/{d.str.slice(5, 7)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Khối thống kê chỉ số */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-blue-50/70 border border-blue-200/80 p-3.5 rounded-3xl shadow-xs text-center">
              <span className="text-[11px] font-black text-blue-700 block mb-0.5 tracking-wide">
                KỶ LỤC DÀI NHẤT
              </span>
              <span className="text-xl font-black text-blue-950">{streakData.longest_streak} ngày</span>
            </div>
            <div className="bg-purple-50/70 border border-purple-200/80 p-3.5 rounded-3xl shadow-xs text-center">
              <span className="text-[11px] font-black text-purple-700 block mb-0.5 tracking-wide">
                BẢO HIỂM STREAK
              </span>
              <span className="text-xl font-black text-purple-950">🛡️ {streakData.streak_freeze} lượt</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-600 text-white font-black text-xs rounded-2xl border-0 cursor-pointer shadow-lg shadow-orange-500/25 active:scale-[0.98] transition mt-1"
          >
            Tiếp Tục Ôn Luyện
          </button>
        </div>
      )}

      {/* 4. Tab Bảng Xếp Hạng Thực Tế */}
      {activeTab === "leaderboard" && (
        <div className="px-3.5 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black text-slate-800">Top Học Bá Điểm Cao Toàn Trường</span>
            <span className="text-[11px] text-slate-500 font-semibold">Theo điểm XP tích lũy</span>
          </div>

          {!loading && myRank && (
            <div className="flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-blue-50 border border-blue-100" role="status">
              <div className="w-10 h-10 rounded-xl bg-[#0045ce] text-white flex items-center justify-center font-black text-sm shrink-0">
                {myRank.rank ? `#${myRank.rank}` : "–"}
              </div>
              <div className="min-w-0">
                {myRank.rank ? (
                  <>
                    <p className="text-xs font-black text-slate-900 m-0">Bạn đang xếp hạng {myRank.rank}/{myRank.total}</p>
                    <p className="text-xs text-slate-600 m-0">{myRank.xp} XP tích lũy, chuỗi {myRank.streak} ngày</p>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-black text-slate-900 m-0">Bạn chưa có tên trên bảng xếp hạng</p>
                    <p className="text-xs text-slate-600 m-0">Hoàn thành một nhiệm vụ hằng ngày để nhận 10 XP và được xếp hạng.</p>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {loading ? (
              <div className="text-center py-16 text-slate-500 text-xs font-bold bg-white rounded-3xl border border-slate-200">
                <div className="spinner-border spinner-border-sm text-blue-600 mb-2"></div>
                <p className="m-0">Đang đồng bộ thứ hạng từ CSDL...</p>
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="text-center py-16 text-slate-500 text-xs font-semibold bg-white rounded-3xl border border-slate-200">
                Chưa có dữ liệu sinh viên trong bảng xếp hạng!
              </div>
            ) : (
              leaderboard.map((user, idx) => {
                const isTop1 = idx === 0;
                const isTop2 = idx === 1;
                const isTop3 = idx === 2;

                // So sánh đa tầng: Khớp ID số, MSSV, hoặc Tên để đảm bảo luôn tô sáng chính mình
                const itemUserId = String(user.user_id || "");
                const itemCode = String(user.student_code || "").toLowerCase().trim();
                const itemName = String(user.user_name || "").toLowerCase().trim();

                const isMe = 
                  (myIdentifiers.id && itemUserId === myIdentifiers.id) ||
                  (myIdentifiers.code && itemCode && itemCode === myIdentifiers.code) ||
                  (myIdentifiers.name && itemName === myIdentifiers.name);

                return (
                  <div
                    key={user.user_id || idx}
                    className={`flex items-center justify-between p-3 rounded-2xl border transition ${
                      isMe
                        ? "bg-amber-50/90 border-amber-300 shadow-sm ring-2 ring-amber-400/60"
                        : isTop1
                        ? "bg-amber-100/60 border-amber-300 shadow-2xs"
                        : "bg-white border-slate-200/90 shadow-2xs"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0 pr-2">
                      <span
                        className={`w-7 h-7 rounded-xl flex items-center justify-center font-black shrink-0 ${
                          isTop1
                            ? "bg-amber-500 text-slate-900 shadow-xs text-sm"
                            : isTop2
                            ? "bg-slate-400 text-white text-sm"
                            : isTop3
                            ? "bg-amber-700 text-white text-sm"
                            : "bg-slate-100 text-slate-500 text-xs"
                        }`}
                      >
                        {isTop1 ? "🥇" : isTop2 ? "🥈" : isTop3 ? "🥉" : idx + 1}
                      </span>

                      <img
                        src={user.avatar || DEFAULT_AVATAR}
                        alt="Avatar"
                        className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                        onError={(e) => { e.target.src = DEFAULT_AVATAR; }}
                      />

                      <div className="truncate flex-1 min-w-0">
                        <span
                          className={`text-xs font-black block truncate leading-tight ${
                            isMe ? "text-amber-900" : "text-slate-900"
                          }`}
                        >
                          {user.user_name} {isMe && <b className="text-amber-600 font-extrabold">(Bạn)</b>}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium block truncate mt-0.5">
                          {user.student_code ? `${user.student_code} • ` : ""}🔥 {user.streak || 0} ngày liên tiếp
                        </span>
                      </div>
                    </div>

                    <div className="text-end shrink-0 pl-1">
                      <span className="text-xs font-black text-blue-600 block leading-tight">{user.xp || 0} XP</span>
                      <span className="text-[11px] text-slate-500 font-bold block mt-0.5">tích lũy</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StreakLeaderboardSection;