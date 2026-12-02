// src/services/lazyPage.jsx
// [OLD-2] Tách các tab nặng ra file riêng để lần mở app đầu tiên chỉ tải & phân tích Trang chủ.
// Máy cũ (iPhone 7/8, X) phân tích JS chậm, 1 file 530KB làm màn hình trắng lâu khi vào app.
// Sau khi app hiện lên, các tab được tải sẵn ngầm nên khi bấm chuyển tab vẫn mở ngay.
import React, { Component, lazy } from "react";

const loaders = [];

// Mạng chập chờn: thử lại 1 lần sau 800ms trước khi báo lỗi
export const lazyPage = (factory) => {
  const load = () => factory().catch(() => new Promise((r) => setTimeout(r, 800)).then(factory));
  loaders.push(load);
  return lazy(load);
};

// Tải sẵn các tab sau khi app đã hiển thị
export const prefetchPages = () => {
  loaders.forEach((load) => {
    load().catch(() => {});
  });
};

export const PageFallback = () => (
  <div className="py-16 flex justify-center" aria-label="Đang mở trang">
    <div className="spinner-border spinner-border-sm text-primary" role="status"></div>
  </div>
);

// Không tải được file của tab (mất mạng): hiện nút thử lại thay vì trắng màn hình
export class PageErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err) {
    console.error("Lỗi mở trang:", err);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="text-center py-14 px-6">
        <i className="bi bi-wifi-off text-[28px] text-slate-400" aria-hidden="true"></i>
        <p className="text-[15px] font-bold text-slate-800 m-0 mt-2">Chưa mở được trang này</p>
        <p className="text-[13px] text-slate-500 m-0 mt-1">Kiểm tra kết nối mạng rồi thử lại.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="press mt-4 h-11 px-5 rounded-2xl border-0 bg-[#0045ce] text-white text-[14px] font-bold"
        >
          Thử lại
        </button>
      </div>
    );
  }
}
