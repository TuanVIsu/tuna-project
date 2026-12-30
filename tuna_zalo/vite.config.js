// vite.config.js — TUNA web (chạy trên trình duyệt; bản Zalo Mini App đã gỡ ở ZALO-RM1).
//   Chạy thử: npm run dev        Build: npm run build -> dist-web/ (đưa thư mục này lên Render Static Site)
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  publicDir: "public-web",
  server: {
    port: 3001,
    // bootstrap-icons cài ở node_modules của thư mục gốc; không cho đọc thì mọi icon thành ô vuông khi chạy dev
    fs: { allow: [".", "../node_modules"] },
  },
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
  },
  css: { preprocessorOptions: { scss: { api: "modern-compiler" } } },
});
