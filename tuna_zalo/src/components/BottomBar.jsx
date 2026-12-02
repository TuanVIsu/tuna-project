// src/components/BottomBar.jsx
import React from "react";

// [L2] Các màn mở từ Trang chủ (Bài tập, Lịch trình, Xếp hạng) vẫn làm sáng tab "Trang chủ"
// để người dùng biết mình đang ở nhánh nào và bấm lại là quay về.
const PARENT_TAB = { tasks: "home", timeline: "home", streak: "home" };

export const BottomBar = ({ activeTab, setActiveTab }) => {
  const currentRoot = PARENT_TAB[activeTab] || activeTab;
  const tabs = [
    {
      id: "home",
      label: "Trang chủ",
      icon: (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
          <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
        </svg>
      ),
    },
    {
      id: "aihub",
      label: "AI Hub",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="7.5" />
          <path strokeLinecap="round" d="M12 9v3l2 2M9 4.5V2m6 2.5V2" />
        </svg>
      ),
    },
    {
      id: "docs",
      label: "Tài liệu",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      id: "community",
      label: "Cộng đồng",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      ),
    },
    {
      id: "profile",
      label: "Thông tin",
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
    },
  ];

  return (
    <nav 
      className="fixed bottom-0 left-0 right-0 w-full bg-white/95 backdrop-blur-xl border-t border-slate-200/80 px-1 pt-1.5 flex justify-between items-center z-40 select-none shadow-[0_-8px_25px_rgba(0,69,206,0.07)]"
      style={{ paddingBottom: "max(var(--sab, 0px), 8px)" }}
    >
      {tabs.map((tab) => {
        const isActive = currentRoot === tab.id;
        return (
          <button
            type="button"
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            aria-label={tab.label}
            aria-current={isActive ? "page" : undefined}
            className="press flex-1 min-w-0 min-h-[48px] flex justify-center items-center border-0 bg-transparent p-0"
          >
            {/* [M6] Tab đang chọn: icon trong vòng tròn xanh nhạt có quầng sáng, chữ màu thương hiệu */}
            <div className="flex flex-col items-center justify-center gap-1 py-1">
              <span
                aria-hidden="true"
                className={`w-12 h-8 rounded-full flex items-center justify-center transition-all duration-200 ease-out ${
                  isActive
                    ? "bg-blue-50 text-[#0045ce] shadow-[0_0_18px_rgba(0,69,206,0.35)]"
                    : "bg-transparent text-slate-500"
                }`}
              >
                {tab.icon}
              </span>
              <span
                className={`text-[11px] whitespace-nowrap leading-none ${
                  isActive ? "text-[#0045ce] font-bold" : "text-slate-500 font-semibold"
                }`}
              >
                {tab.label}
              </span>
            </div>
          </button>
        );
      })}
    </nav>
  );
};

export default BottomBar;