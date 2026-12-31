// src/main.jsx — điểm vào của TUNA web.
import { createRoot } from "react-dom/client";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./css/tailwind.scss";
import "./css/app.scss";

// [Bảo mật] Tự động gửi JWT cho mọi request tới backend TUNA
import { installAuthFetch } from "./config";
installAuthFetch();

import IndexPage from "./pages/index/index";
import { enableOffline } from "./services/offline"; // [OFF1]

createRoot(document.getElementById("app")).render(<IndexPage />);
enableOffline();
