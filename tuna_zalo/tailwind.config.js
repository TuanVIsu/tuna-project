module.exports = {
  // [DEP2] Khai báo content kiểu Tailwind 3 (kiểu { enabled, content } cũ làm Tailwind cảnh báo mỗi lần build).
  // Bỏ darkMode theo thuộc tính zaui-theme của Zalo: app không có class dark: nào.
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        mono: ["Roboto Mono", "monospace"],
      },
    },
  },
};
