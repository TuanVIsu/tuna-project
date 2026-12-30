// src/components/PageHero.jsx
// [N6] Dải xanh đầu trang dùng chung cho mọi tab: tiêu đề + 1 dòng số liệu + nút hành động.
// Họa tiết quỹ đạo và các nút nối lấy từ logo TUNA. Khối nội dung ngay sau nên có class "hero-overlap".

// Cung quỹ đạo + 3 nút, chỉ để trang trí
export const Orbit = ({ className = "" }) => (
  <svg
    className={`pointer-events-none absolute ${className}`}
    width="220"
    height="220"
    viewBox="0 0 220 220"
    fill="none"
    aria-hidden="true"
  >
    <path d="M30 150 A 90 90 0 1 1 190 150" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
    <path d="M58 132 L 96 96 L 140 118" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
    <circle cx="58" cy="132" r="6" fill="#0045ce" stroke="rgba(255,255,255,0.55)" strokeWidth="2.5" />
    <circle cx="96" cy="96" r="6" fill="#0045ce" stroke="rgba(255,255,255,0.55)" strokeWidth="2.5" />
    <circle cx="140" cy="118" r="7" fill="#f59e0b" stroke="rgba(255,255,255,0.7)" strokeWidth="2.5" />
    <circle cx="30" cy="150" r="4" fill="rgba(255,255,255,0.4)" />
  </svg>
);

export const PageHero = ({ title, subtitle, action, children, onBack, tall = true }) => (
  <div className={`hero-band full-bleed px-5 text-white ${tall ? "pb-14" : "pb-5"}`} style={{ marginTop: -28, paddingTop: 24 }}>
    <Orbit className="-right-24 -top-24 opacity-90" />
    <div className="relative flex items-end justify-between gap-3">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Quay lại"
          className="press -ml-2 mb-0.5 w-11 h-11 shrink-0 rounded-full border-0 bg-transparent text-white flex items-center justify-center"
        >
          <i className="bi bi-arrow-left text-[20px]" aria-hidden="true"></i>
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className={`${String(title || "").length > 30 ? "text-[18px]" : "text-[22px]"} font-bold leading-tight tracking-tight m-0 wrap-name`}>{title}</h1>
        {subtitle && <p className="text-[13px] text-blue-100/90 m-0 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
    {children && <div className="relative mt-3">{children}</div>}
  </div>
);

// Nút dạng "kính" đặt trong dải xanh
export const HeroButton = ({ icon, children, className = "", ...rest }) => (
  <button
    type="button"
    {...rest}
    className={`press h-10 px-3.5 rounded-xl border border-white/25 text-white text-[13px] font-bold flex items-center gap-1.5 whitespace-nowrap ${className}`}
    style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
  >
    {icon && <i className={`bi ${icon}`} aria-hidden="true"></i>}
    {children}
  </button>
);

// [N8] Hình minh hoạ cho trạng thái trống: 3 nút nối nhau, nút cuối màu cam (như logo)
export const EmptyPath = ({ className = "" }) => (
  <svg className={className} width="72" height="28" viewBox="0 0 72 28" fill="none" aria-hidden="true">
    <path d="M8 20 L 34 8 L 62 16" stroke="#cbd5e1" strokeWidth="2.5" strokeDasharray="4 4" strokeLinecap="round" />
    <circle cx="8" cy="20" r="5.5" fill="#fff" stroke="#0045ce" strokeWidth="3" />
    <circle cx="34" cy="8" r="5.5" fill="#fff" stroke="#93c5fd" strokeWidth="3" />
    <circle cx="62" cy="16" r="6.5" fill="#f59e0b" stroke="#fff" strokeWidth="2.5" />
  </svg>
);

export default PageHero;
