// src/main.web.jsx — điểm vào của bản web (bản Zalo dùng app.jsx). Chỉ khác ở chỗ không nạp gì của Zalo.
import { createRoot } from "react-dom/client";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./css/tailwind.scss";
import "./css/app.scss";

// [Bảo mật] Tự động gửi JWT cho mọi request tới backend TUNA
import { installAuthFetch } from "./config";
installAuthFetch();

import IndexPage from "./pages/index/index";

createRoot(document.getElementById("app")).render(<IndexPage />);
