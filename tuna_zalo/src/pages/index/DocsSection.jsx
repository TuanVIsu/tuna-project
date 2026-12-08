// tuna_zalo/src/pages/index/DocsSection.jsx
import { useState, useEffect, useRef, useMemo } from "react";
import { confirmAction } from "../../components/ConfirmSheet";
import { ScreenBar } from "../../components/ScreenBar";
import { PageHero, EmptyPath } from "../../components/PageHero";
import {
  fetchDocumentsFromDB,
  saveDocumentToDB,
  deleteDocumentFromDB,
  saveTaskToDB,
} from "../../services/aiService";

import { API_BASE } from "../../config";
import DOMPurify from "dompurify";
import { extractTextFromFile, ExtractError } from "../../services/extractText";
import { AppToast, useToast } from "../../components/AppToast";
import { useBackLayer } from "../../services/backStack";
import { setDaily } from "../../services/dailyProgress";

// CƠ CHẾ LƯU TRỮ TỆP NHỊ PHÂN TRONG INDEXEDDB (KHÔNG GIỚI HẠN 5MB, KHÔNG MẤT KHI TẢI LẠI TRANG)
const IDB_NAME = "TunaFileStorageDB";
const IDB_STORE = "document_blobs";

const openFileDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const saveBlobToIDB = async (id, blob) => {
  try {
    const db = await openFileDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(blob, id);
    return new Promise((resolve) => {
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
};

const getBlobFromIDB = async (id) => {
  try {
    const db = await openFileDB();
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(id);
    return new Promise((resolve) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

const deleteBlobFromIDB = async (id) => {
  try {
    const db = await openFileDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).delete(id);
  } catch {}
};

export const DocsSection = ({ onNavigateToAIHub }) => {
  // [RB-5] Mở Tài liệu = hoàn thành nhiệm vụ 3 của Trang chủ hôm nay
  useEffect(() => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    setDaily(`daily_docs_opened_${today}`, "true");
    window.dispatchEvent(new Event("tuna_docs_opened"));
  }, []);
  const { toast, showToast, hideToast } = useToast();
  const [documents, setDocuments] = useState(() => {
    try {
      const cached = localStorage.getItem("tuna_cached_docs");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [adminVideos, setAdminVideos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [viewingDoc, setViewingDoc] = useState(null);
  const [activeVideoModal, setActiveVideoModal] = useState(null);
  const [docFilter, setDocFilter] = useState("all");

  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [fileLoading, setFileLoading] = useState(false);
  const [docxHtml, setDocxHtml] = useState("");
  const canvasRef = useRef(null);

  const syncData = async () => {
    try {
      const [docs, libRes] = await Promise.all([
        fetchDocumentsFromDB(),
        fetch(`${API_BASE}/library`).then((r) => r.json()).catch(() => null),
      ]);
      if (docs) setDocuments(docs);
      if (libRes && libRes.success && Array.isArray(libRes.videos)) {
        setAdminVideos(libRes.videos);
      }
    } catch (e) {
      console.error("Lỗi nạp dữ liệu thư viện:", e);
    }
  };

  useEffect(() => {
    syncData();
  }, []);

  // ĐÃ SỬA LỖI: Thuật toán gợi ý Video thông minh (Fuzzy Matching)
  const relevantVideos = useMemo(() => {
    if (!adminVideos || !adminVideos.length) return [];
    if (!documents || !documents.length) return adminVideos.slice(0, 6);

    // 1. Thu thập TẤT CẢ các từ khóa liên quan đến tài liệu của sinh viên
    const documentKeywords = [];
    documents.forEach((d) => {
      if (d.subject) documentKeywords.push(d.subject.toLowerCase().trim());
      if (d.name) {
        // Cắt đuôi mở rộng (.pdf, .docx,...) và các ký tự đặc biệt
        const cleanName = d.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ").toLowerCase().trim();
        if (cleanName) documentKeywords.push(cleanName);
      }
    });

    // 2. Chấm điểm mức độ liên quan của từng video
    const scoredVideos = adminVideos.map(video => {
      let score = 0;
      const videoSubject = (video.subject || "").toLowerCase().trim();
      const videoTitle = (video.title || "").toLowerCase().trim();

      if (videoSubject || videoTitle) {
        for (const kw of documentKeywords) {
          // Tránh các từ khóa quá ngắn (dưới 3 ký tự) gây nhiễu
          if (kw.length > 2) {
             if (videoSubject.includes(kw) || kw.includes(videoSubject)) score += 3;
             if (videoTitle.includes(kw) || kw.includes(videoTitle)) score += 1;
          }
        }
      }
      return { ...video, score };
    });

    // 3. Sắp xếp video theo điểm liên quan giảm dần
    scoredVideos.sort((a, b) => b.score - a.score);

    // 4. Lọc ra các video có liên quan (score > 0)
    const matched = scoredVideos.filter(v => v.score > 0);

    // 5. Trả về tối đa 8 video liên quan. Nếu không có video liên quan nào, fallback trả về 6 video phổ biến nhất.
    return matched.length > 0 ? matched.slice(0, 8) : adminVideos.slice(0, 6);
  }, [documents, adminVideos]);

  const docCounts = useMemo(() => {
    const ai = documents.filter((d) => d.name?.startsWith("[Tóm tắt]") || d.name?.startsWith("[Bản dịch]")).length;
    return { all: documents.length, files: documents.length - ai, ai };
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    return documents.filter((doc) => {
      const isAi = doc.name?.startsWith("[Tóm tắt]") || doc.name?.startsWith("[Bản dịch]");
      if (docFilter === "files") return !isAi;
      if (docFilter === "ai_summary") return isAi;
      return true;
    });
  }, [documents, docFilter]);

  // LOGIC ĐỌC TỆP TRỰC TIẾP TRONG APP CHO CẢ PDF VÀ WORD (.DOCX)
  useEffect(() => {
    if (!viewingDoc) {
      setPdfDoc(null);
      setDocxHtml("");
      setFileLoading(false);
      return;
    }

    const fileNameLower = (viewingDoc.name || "").toLowerCase();
    const isPDF = fileNameLower.endsWith(".pdf") || viewingDoc.type === "PDF";
    const isDOCX = fileNameLower.endsWith(".docx");

    const loadDocumentContent = async () => {
      setFileLoading(true);
      setPdfDoc(null);
      setDocxHtml("");

      // Lấy tệp nhị phân chuẩn từ IndexedDB
      let fileBlob = await getBlobFromIDB(viewingDoc.id);

      // XỬ LÝ ĐỌC PDF TRỰC TIẾP QUA CANVAS
      if (isPDF) {
        let pdfSource = null;
        if (fileBlob) {
          const arrayBuffer = await fileBlob.arrayBuffer();
          pdfSource = { data: arrayBuffer };
        } else if (viewingDoc.fileUrl && viewingDoc.fileUrl.startsWith("http")) {
          pdfSource = viewingDoc.fileUrl;
        }

        if (pdfSource) {
          const renderPdf = (lib) => {
            lib.GlobalWorkerOptions.workerSrc =
              "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

            lib.getDocument(pdfSource).promise
              .then((doc) => {
                setPdfDoc(doc);
                setTotalPages(doc.numPages);
                setPageNum(1);
                setFileLoading(false);
              })
              .catch((err) => {
                console.warn("Lỗi phân giải PDF.js:", err);
                setFileLoading(false);
              });
          };

          if (window.pdfjsLib) {
            renderPdf(window.pdfjsLib);
          } else {
            const script = document.createElement("script");
            script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
            script.onload = () => renderPdf(window.pdfjsLib);
            script.onerror = () => setFileLoading(false);
            document.head.appendChild(script);
          }
        } else {
          setFileLoading(false);
        }
      } 
      // XỬ LÝ ĐỌC WORD (.DOCX) TRỰC TIẾP THÀNH BÀI VIẾT
      else if (isDOCX && fileBlob) {
        const arrayBuffer = await fileBlob.arrayBuffer();
        const renderMammoth = () => {
          if (!window.mammoth) return;
          window.mammoth.convertToHtml({ arrayBuffer })
            .then((result) => {
              // [D3] Làm sạch HTML trước khi render (chặn script, onerror=, href="javascript:"... trong file docx)
              setDocxHtml(DOMPurify.sanitize(result.value || "", { USE_PROFILES: { html: true } }));
              setFileLoading(false);
            })
            .catch(() => setFileLoading(false));
        };

        if (window.mammoth) {
          renderMammoth();
        } else {
          const script = document.createElement("script");
          script.src = "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.4.21/mammoth.browser.min.js";
          // [D3] Subresource Integrity: trình duyệt từ chối chạy nếu file trên CDN bị sửa đổi
          script.integrity = "sha512-bGuEL2NBSooMeQLM6bf6Xdywje4PWKegNTuKpghz2xgFXtRjEs4B3X1ql7nghiCvt8gXBAks5S3KN3Jp3Jgtow==";
          script.crossOrigin = "anonymous";
          script.onload = renderMammoth;
          script.onerror = () => setFileLoading(false);
          document.head.appendChild(script);
        }
      } else {
        setFileLoading(false);
      }
    };

    loadDocumentContent();
  }, [viewingDoc]);

  // VẼ TRANG PDF LÊN CANVAS VỚI TỶ LỆ CHUẨN MÀN HÌNH ĐIỆN THOẠI
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    pdfDoc.getPage(pageNum).then((page) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const context = canvas.getContext("2d");
      const viewport = page.getViewport({ scale: 1.25 });
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      page.render({ canvasContext: context, viewport });
    });
  }, [pdfDoc, pageNum]);

  // LƯU TỆP LÊN HỆ THỐNG VÀ INDEXEDDB
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const validExts = ['.pdf', '.doc', '.docx', '.txt', '.pptx', '.xlsx'];
    const fileNameLower = file.name.toLowerCase();
    const isMatch = validExts.some((ext) => fileNameLower.endsWith(ext));

    if (!isMatch) {
      showToast("Tệp này chưa được hỗ trợ. Hãy chọn PDF, DOC, DOCX, TXT, PPTX hoặc XLSX.", "error");
      e.target.value = '';
      return;
    }

    setUploading(true);
    const newDocId = `doc_${Date.now()}`;

    // [DOC-TXT1] Lấy chữ thật để AI dùng được (trước đây chỉ lưu "Tài liệu: tên file").
    // Không đọc được chữ (.doc, .pptx, .xlsx, PDF scan) vẫn lưu tệp để xem/tải, kèm nhắc khi dùng AI.
    let text = "";
    try {
      text = await extractTextFromFile(file);
    } catch (err) {
      if (err instanceof ExtractError) showToast(`${err.message} Tệp vẫn được lưu để xem.`, "error");
    }

    // Lưu tệp nhị phân gốc vào IndexedDB
    await saveBlobToIDB(newDocId, file);

    const rawName = file.name.substring(0, file.name.lastIndexOf(".")) || file.name;
    const newDoc = {
      id: newDocId,
      name: file.name,
      subject: rawName.replace(/[-_]/g, " ").trim(),
      size: `${(file.size / 1024).toFixed(1)} KB`,
      content: text || `Tài liệu: ${file.name}`,
      type: file.name.split(".").pop().toUpperCase(),
      date: "Vừa cập nhật",
    };

    setDocuments((prev) => [newDoc, ...prev]);
    await saveDocumentToDB(newDoc);
    setUploading(false);
  };

  const handleDeleteDoc = async (e, docId) => {
    e.stopPropagation();
    if (!(await confirmAction({ title: "Xóa tài liệu này?", message: "Tài liệu sẽ bị xóa khỏi danh sách của bạn.", confirmText: "Xóa", danger: true }))) return;

    const targetDoc = documents.find((d) => d.id === docId);
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    await deleteDocumentFromDB(docId);
    await deleteBlobFromIDB(docId);

    if (
      targetDoc &&
      (targetDoc.type === "AI_SUMMARY" ||
        targetDoc.name?.startsWith("[Tóm tắt]") ||
        targetDoc.name?.startsWith("[Bản dịch]"))
    ) {
      try {
        const rawCachedTasks = localStorage.getItem("tuna_cached_tasks");
        if (rawCachedTasks) {
          const cachedTasks = JSON.parse(rawCachedTasks);
          const updatedTasks = cachedTasks.map((t) => {
            const isMatch =
              targetDoc.name.includes(t.docName) || t.docName?.includes(targetDoc.subject);
            if (isMatch && (t.featureId === "summary" || t.featureId === "translate")) {
              const resetTask = { ...t, isDocSaved: false, isSaved: false };
              saveTaskToDB(resetTask).catch(() => {});
              return resetTask;
            }
            return t;
          });
          localStorage.setItem("tuna_cached_tasks", JSON.stringify(updatedTasks));
        }
      } catch (err) {
        console.error("Lỗi đồng bộ cờ task khi xóa tài liệu:", err);
      }
    }
  };

  // TẢI XUỐNG HOẶC MỞ QUA BỘ XEM CỦA MÁY
  const handleDownloadFile = async (doc) => {
    let blob = await getBlobFromIDB(doc.id);
    let blobUrl = "";

    if (blob) {
      blobUrl = URL.createObjectURL(blob);
    } else if (doc.downloadUrl && doc.downloadUrl.startsWith("http")) {
      window.open(doc.downloadUrl, "_blank");
      return;
    } else {
      const textBlob = new Blob([doc.content || ""], { type: "text/plain;charset=utf-8" });
      blobUrl = URL.createObjectURL(textBlob);
    }

    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = doc.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  };

  const getEmbedUrl = (url) => {
    if (!url) return "";
    if (url.includes("embed/")) return url;
    const matchWatch = url.match(/[?&]v=([^&]+)/);
    if (matchWatch) return `https://www.youtube.com/embed/${matchWatch[1]}`;
    const matchShort = url.match(/youtu\.be\/([^?&]+)/);
    if (matchShort) return `https://www.youtube.com/embed/${matchShort[1]}`;
    return url;
  };

  const renderDocFileIcon = (doc) => {
    const isAi = doc.name?.startsWith("[Tóm tắt]") || doc.name?.startsWith("[Bản dịch]");
    if (isAi) {
      return (
        <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg shrink-0 border border-amber-200 shadow-2xs">
          <i className="bi bi-file-earmark-text-fill"></i>
        </div>
      );
    }

    const cleanExt = (doc.name?.split(".").pop() || doc.type || "DOC").toUpperCase();
    switch (cleanExt) {
      case "PDF":
        return (
          <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-lg shrink-0 border border-rose-100 shadow-2xs">
            <i className="bi bi-file-earmark-pdf-fill"></i>
          </div>
        );
      case "DOC":
      case "DOCX":
        return (
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center text-lg shrink-0 border border-blue-100 shadow-2xs">
            <i className="bi bi-file-earmark-word-fill"></i>
          </div>
        );
      case "PPT":
      case "PPTX":
        return (
          <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg shrink-0 border border-amber-100 shadow-2xs">
            <i className="bi bi-file-earmark-easel-fill"></i>
          </div>
        );
      default:
        return (
          <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center text-lg shrink-0 border border-slate-200 shadow-2xs">
            <i className="bi bi-file-earmark-richtext-fill"></i>
          </div>
        );
    }
  };

  // [L1][L7] Back / Esc đóng màn đọc tài liệu và video
  useBackLayer(!!viewingDoc, () => setViewingDoc(null));
  useBackLayer(!!activeVideoModal, () => setActiveVideoModal(null));

  if (viewingDoc) {
    const isAiDoc = viewingDoc.name?.startsWith("[Tóm tắt]") || viewingDoc.name?.startsWith("[Bản dịch]");
    const ext = (viewingDoc.name?.split(".").pop() || viewingDoc.type || (isAiDoc ? "VĂN BẢN AI" : "DOC")).toUpperCase();

    return (
      <div className="position-fixed top-0 start-0 w-100 h-100 bg-[#F8FAFC] d-flex flex-column z-50 overflow-hidden">
        <ScreenBar title={viewingDoc.name} subtitle={isAiDoc ? "Bản tóm tắt AI" : `Tệp ${ext}`} onBack={() => setViewingDoc(null)} />
        <div className="bg-white border-b border-slate-200/80 shadow-xs shrink-0 z-20 select-none">
          
          
          <div className="px-3.5 pb-2.5 flex items-center justify-between gap-2 border-t border-slate-50 pt-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="text-xs font-bold text-slate-500 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200 truncate">
                {isAiDoc ? "Bản Tóm Tắt AI" : ext} • <b className="text-[#0045ce]">{viewingDoc.size}</b>
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isAiDoc && onNavigateToAIHub && (
                <button
                  onClick={() => {
                    setViewingDoc(null);
                    onNavigateToAIHub();
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-black border-0 cursor-pointer shadow-xs active:scale-95 transition flex items-center gap-1.5 bg-amber-400 text-slate-950 hover:bg-amber-500"
                >
                  <i className="bi bi-patch-question-fill"></i>
                  <span>Tạo Quiz</span>
                </button>
              )}
              <button
                onClick={() => handleDownloadFile(viewingDoc)}
                className="px-3 py-1.5 rounded-xl text-xs font-black border-0 cursor-pointer shadow-xs active:scale-95 transition flex items-center gap-1.5 bg-[#0045ce] text-white hover:bg-blue-700"
              >
                <i className="bi bi-cloud-arrow-down-fill"></i>
                <span>Tải về</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 w-100 bg-slate-100 d-flex flex-column overflow-hidden position-relative">
          {isAiDoc ? (
            <div 
              className="flex-1 overflow-y-auto p-3.5 max-w-lg mx-auto w-full"
              style={{ paddingBottom: "calc(var(--sab, 0px) + 36px)" }}
            >
              <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200/80 leading-relaxed text-slate-800 text-xs whitespace-pre-wrap">
                <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
                  <span className="font-extrabold text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    Nội dung tóm tắt kiến thức
                  </span>
                  <span className="text-[11px] text-slate-500">{viewingDoc.date}</span>
                </div>
                {viewingDoc.content || "Chưa có nội dung chi tiết."}
              </div>
            </div>
          ) : fileLoading ? (
            <div className="d-flex flex-column align-items-center justify-content-center h-100 text-muted">
              <div className="spinner-border spinner-border-sm text-[#0045ce] mb-2"></div>
              <small className="fw-bold">Đang tải và kết xuất nội dung...</small>
            </div>
          ) : ext === "PDF" && pdfDoc ? (
            <div className="d-flex flex-column h-100">
              <div className="flex-1 overflow-auto d-flex justify-content-center p-2 bg-slate-200">
                <canvas ref={canvasRef} className="shadow rounded-3 bg-white" style={{ maxWidth: "100%" }} />
              </div>
              <div 
                className="bg-white p-2 border-top d-flex align-items-center justify-content-between px-3"
                style={{ paddingBottom: "max(var(--sab, 0px), 8px)" }}
              >
                <button
                  disabled={pageNum <= 1}
                  onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                  className="btn btn-sm btn-light rounded-pill px-3 fw-bold border flex items-center gap-1"
                >
                  <i className="bi bi-chevron-left"></i> Trước
                </button>
                <span className="small font-bold text-slate-700">Trang {pageNum} / {totalPages}</span>
                <button
                  disabled={pageNum >= totalPages}
                  onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
                  className="btn btn-sm btn-light rounded-pill px-3 fw-bold border flex items-center gap-1"
                >
                  Sau <i className="bi bi-chevron-right"></i>
                </button>
              </div>
            </div>
          ) : docxHtml ? (
            <div 
              className="flex-1 overflow-y-auto p-4 max-w-lg mx-auto w-full bg-white my-2 rounded-3xl shadow-sm border leading-relaxed text-xs"
              style={{ paddingBottom: "calc(var(--sab, 0px) + 36px)" }}
              dangerouslySetInnerHTML={{ __html: docxHtml }}
            />
          ) : viewingDoc.content && !viewingDoc.content.startsWith("Tài liệu:") && ext === "TXT" ? (
            <div 
              className="flex-1 overflow-y-auto p-3.5 max-w-lg mx-auto w-full"
              style={{ paddingBottom: "calc(var(--sab, 0px) + 36px)" }}
            >
              <div className="bg-white rounded-3xl p-4 shadow-sm border border-slate-200/80 leading-relaxed text-slate-800 text-xs whitespace-pre-wrap">
                {viewingDoc.content}
              </div>
            </div>
          ) : (
            <div className="p-4 h-100 d-flex flex-column justify-content-center align-items-center">
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm w-full max-w-sm text-center space-y-3">
                <div className="w-16 h-16 rounded-3xl mx-auto flex items-center justify-center text-3xl font-black bg-blue-50 text-[#0045ce] border border-blue-100">
                  <i className="bi bi-file-earmark-text-fill"></i>
                </div>
                <h4 className="text-sm font-black text-slate-900 m-0 break-words">{viewingDoc.name}</h4>
                <p className="text-xs text-slate-500 m-0">Tệp tài liệu cần mở bằng trình đọc chuyên dụng.</p>
                <button
                  onClick={() => handleDownloadFile(viewingDoc)}
                  className="w-full py-2.5 bg-[#0045ce] hover:bg-blue-700 text-white rounded-2xl text-xs font-black border-0 cursor-pointer shadow-md flex items-center justify-center gap-1.5 active:scale-95 transition"
                >
                  <i className="bi bi-box-arrow-up-right"></i> Mở tệp / Tải về máy
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-24 px-1 w-full max-w-full">
      <AppToast toast={toast} onClose={hideToast} />
      <PageHero
        title="Tài liệu của tôi"
        subtitle={`${docCounts.all} tài liệu · ${relevantVideos.length} video bài giảng`}
        action={
        <label
          aria-label="Tải tệp lên"
          className={`press h-10 px-3.5 rounded-xl border border-white/25 text-white font-bold text-[13px] flex items-center gap-1.5 m-0 cursor-pointer ${uploading ? "opacity-60 pointer-events-none" : ""}`}
          style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
        >
          {uploading ? (
            <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
          ) : (
            <i className="bi bi-cloud-arrow-up-fill text-sm" aria-hidden="true"></i>
          )}
          <span>{uploading ? "Đang đọc tệp…" : "Tải lên"}</span>
          <input
            type="file"
            accept="application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.pdf,.doc,.docx,.txt"
            onClick={(e) => { e.target.value = null; }}
            onChange={handleFileUpload}
            disabled={uploading}
            className="hidden"
          />
        </label>
        }
      />

      <div className="hero-overlap card-soft !rounded-2xl p-1 flex items-center gap-1" role="tablist">
        {[
          { id: "all", label: "Tất cả", count: docCounts.all },
          { id: "files", label: "Tệp", count: docCounts.files },
          { id: "ai_summary", label: "Tóm tắt AI", count: docCounts.ai },
        ].map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={docFilter === tab.id}
            key={tab.id}
            onClick={() => setDocFilter(tab.id)}
            className={`press flex-1 h-10 rounded-xl text-xs font-bold border-0 flex items-center justify-center gap-1.5 whitespace-nowrap ${
              docFilter === tab.id
                ? "bg-[#0045ce] text-white shadow-xs"
                : "bg-transparent text-slate-600"
            }`}
          >
            {tab.label}
            <span className={`min-w-[18px] px-1 rounded-full text-[11px] leading-[18px] ${docFilter === tab.id ? "bg-white/20" : "bg-slate-100 text-slate-600"}`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      <div className="card-soft p-3">
        {filteredDocuments.length === 0 ? (
          <div className="text-center py-5 rounded-2xl bg-slate-50">
            <EmptyPath className="mx-auto mb-2 block" />
            <p className="text-xs text-slate-600 font-semibold m-0">Chưa có tài liệu. Bấm “Tải lên” để thêm.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
            {filteredDocuments.map((doc) => {
              const isAi = doc.name?.startsWith("[Tóm tắt]") || doc.name?.startsWith("[Bản dịch]");
              const ext = (doc.name?.split(".").pop() || doc.type || (isAi ? "TÓM TẮT" : "DOC")).toUpperCase();

              return (
                <div
                  key={doc.id}
                  onClick={() => setViewingDoc(doc)}
                  className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 hover:border-blue-300 transition flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
                    {renderDocFileIcon(doc)}

                    <div className="truncate flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span
                          className={`px-1.5 py-0.2 rounded font-black text-[11px] uppercase ${
                            isAi ? "bg-amber-100 text-amber-800 border border-amber-200" : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {isAi ? "AI Tóm Tắt" : ext}
                        </span>
                        <span className="text-[11px] text-slate-500">{doc.date || "Vừa lưu"}</span>
                      </div>
                      <h5 className="text-xs font-black text-slate-900 m-0 truncate leading-snug break-words">
                        {doc.name}
                      </h5>
                      <p className="text-[11px] text-slate-500 font-medium m-0 mt-0.5 truncate">
                        {doc.subject ? `${doc.subject} • ` : ""}{doc.size}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteDoc(e, doc.id)}
                      aria-label={`Xóa ${doc.name || "tài liệu"}`}
                      className="press w-11 h-11 rounded-xl bg-transparent text-slate-500 hover:text-rose-600 flex items-center justify-center text-sm border-0"
                    >
                      <i className="bi bi-trash3" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card-soft p-3.5 space-y-2.5">
        <h4 className="section-title !text-[15px] px-1 flex items-center gap-1.5">
          <i className="bi bi-play-circle-fill text-rose-600" aria-hidden="true"></i> Video bài giảng
        </h4>

        {relevantVideos.length === 0 ? (
          <div className="text-center py-6 border border-slate-150 rounded-2xl bg-slate-50/50">
            <i className="bi bi-camera-video-off text-2xl text-slate-300 mb-1 block"></i>
            <p className="text-xs text-slate-500 font-medium m-0">Chưa có bài giảng video cho môn học này.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {relevantVideos.map((vid) => (
              <div
                key={vid.id}
                onClick={() => setActiveVideoModal(vid)}
                className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-rose-300 transition flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center text-lg shrink-0 border border-rose-100 shadow-2xs">
                    <i className="bi bi-youtube"></i>
                  </div>
                  <div className="truncate flex-1 min-w-0">
                    <div className="flex items-center gap-1 mb-0.5">
                      <span className="px-1.5 py-0.2 rounded text-[11px] font-black bg-blue-50 text-[#0045ce] border border-blue-200">
                        {vid.subject}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        Năm {vid.year} • K{vid.semester}
                      </span>
                    </div>
                    <h5 className="text-xs font-black text-slate-900 m-0 truncate break-words">{vid.title}</h5>
                    <p className="text-[11px] text-slate-500 m-0">
                      GV: <b className="text-slate-600">{vid.author}</b> {vid.duration ? `• ${vid.duration}` : ""}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 font-black text-[11px] shrink-0 border border-rose-200 flex items-center gap-1">
                  <i className="bi bi-play-fill"></i> Xem
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {activeVideoModal && (
        <div
          className="backdrop-enter position-fixed top-0 start-0 w-100 h-100 bg-black/70 d-flex align-items-center justify-content-center p-3 z-50"
          onClick={() => setActiveVideoModal(null)}
        >
          <div className="sheet-enter bg-white rounded-3xl p-3.5 w-full max-w-[420px] shadow-2xl flex flex-col gap-2.5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-2">
              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-black text-[11px]">
                {activeVideoModal.subject}
              </span>
              <button type="button" onClick={() => setActiveVideoModal(null)} aria-label="Đóng video" className="btn btn-light rounded-circle border-0 w-11 h-11 d-flex align-items-center justify-content-center">
                <i className="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>
            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-inner">
              <iframe
                className="w-full h-full border-0"
                src={getEmbedUrl(activeVideoModal.embedUrl)}
                title={activeVideoModal.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              ></iframe>
            </div>
            <div>
              <h4 className="text-xs font-black text-slate-900 m-0 leading-snug break-words">{activeVideoModal.title}</h4>
              <p className="text-[11px] text-slate-500 m-0 mt-0.5">
                Biên soạn: <b className="text-slate-700">{activeVideoModal.author}</b> • Năm {activeVideoModal.year} Kỳ {activeVideoModal.semester}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DocsSection;