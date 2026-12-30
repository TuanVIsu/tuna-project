// vite.config.web.js — bản TUNA chạy trên trình duyệt (không có Zalo). Bản Zalo vẫn dùng vite.config.js.
//   Chạy thử: npm run dev:web        Build: npm run build:web -> dist-web/ (đưa thư mục này lên Render Static Site)
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const WEB_HTML = "index.web.html";

// Trang gốc của bản web là index.web.html (index.html dành cho Zalo) nhưng khi phát hành phải tên index.html
const webEntry = () => ({
  name: "tuna-web-entry",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (/^\/(index\.html)?(\?|$)/.test(req.url || "")) req.url = `/${WEB_HTML}`;
      next();
    });
  },
  generateBundle: {
    order: "post",
    handler(_options, bundle) {
      if (bundle[WEB_HTML]) bundle[WEB_HTML].fileName = "index.html";
    },
  },
});

export default defineConfig({
  plugins: [react(), webEntry()],
  publicDir: "public-web",
  server: {
    port: 3001,
    // bootstrap-icons cài ở node_modules của thư mục gốc; không cho đọc thì mọi icon thành ô vuông khi chạy dev
    fs: { allow: [".", "../node_modules"] },
  },
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
    rollupOptions: { input: WEB_HTML },
  },
  css: { preprocessorOptions: { scss: { api: "modern-compiler" } } },
});
