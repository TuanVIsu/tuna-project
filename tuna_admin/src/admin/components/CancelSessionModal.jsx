// src/admin/components/CancelSessionModal.jsx
// [NGHI1] Báo nghỉ một buổi học (kèm buổi học bù nếu đã chốt), hoặc xếp buổi bù cho buổi đã báo nghỉ.
import { useState } from "react";

const REASONS = ["Giảng viên bận công tác", "Giảng viên ốm", "Phòng học bảo trì", "Trùng sự kiện của trường"];
const labelStyle = { fontSize: "12px" };

export const CancelSessionModal = ({ item, mode = "cancel", busy, onClose, onSubmit }) => {
  const onlyMakeup = mode === "makeup";
  const [reason, setReason] = useState("");
  const [withMakeup, setWithMakeup] = useState(onlyMakeup);
  const [makeup, setMakeup] = useState({
    specificDate: "",
    startPeriod: Number(item.startPeriod) || 1,
    endPeriod: Number(item.endPeriod) || 3,
    room: item.room || "",
  });
  const [error, setError] = useState("");
  const set = (key) => (e) => setMakeup((prev) => ({ ...prev, [key]: e.target.type === "number" ? Number(e.target.value) : e.target.value }));
  const classes = [item.className || "Chung khóa", ...(item.sharedClasses || [])].join(", ");
  const [today] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (withMakeup && makeup.startPeriod > makeup.endPeriod) {
      setError("Tiết bắt đầu phải nhỏ hơn hoặc bằng tiết kết thúc!");
      return;
    }
    setError("");
    // Lỗi (trùng phòng, trùng giờ…) hiện ngay trong hộp thoại, giữ nguyên những gì đã nhập
    const message = await onSubmit(onlyMakeup ? makeup : { reason, makeup: withMakeup ? makeup : undefined });
    if (message) setError(message);
  };

  return (
    <div className="modal show d-block p-2 p-sm-3" role="dialog" aria-modal="true" aria-labelledby="cancel-title" style={{ backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 1065 }}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: "480px" }}>
        <form onSubmit={submit} className="modal-content border-0 shadow-lg rounded-4 overflow-hidden bg-white">
          <div className="d-flex align-items-center justify-content-between px-4 pt-4 pb-2 border-bottom">
            <h6 id="cancel-title" className="fw-bold mb-0 text-dark">{onlyMakeup ? "Xếp lịch học bù" : "Báo nghỉ buổi học"}</h6>
            <button type="button" onClick={onClose} disabled={busy} className="btn-close" aria-label="Đóng"></button>
          </div>

          <div className="modal-body px-4 py-3 d-flex flex-column gap-3">
            <div className="rounded-3 border px-3 py-2 bg-light">
              <span className="fw-bold text-dark d-block">{item.subjectName}</span>
              <small className="text-secondary d-block">
                {String(item.specificDate || "").split("-").reverse().join("/")}, tiết {item.startPeriod} - {item.endPeriod}, phòng {item.room}
              </small>
              <small className="text-secondary d-block">Lớp: {classes}</small>
            </div>

            {!onlyMakeup && (
              <div>
                <label htmlFor="cancel-reason" className="form-label text-secondary fw-bold mb-1" style={labelStyle}>Lý do nghỉ *</label>
                <textarea
                  id="cancel-reason"
                  rows={2}
                  required
                  autoFocus
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="form-control form-control-sm rounded-3"
                  placeholder="Sinh viên sẽ đọc được lý do này"
                />
                <div className="d-flex flex-wrap gap-1 mt-2">
                  {REASONS.map((r) => (
                    <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={reason === r} className={`btn btn-sm rounded-pill border ${reason === r ? "btn-primary" : "btn-light"}`} style={labelStyle}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!onlyMakeup && (
              <label className="d-flex align-items-center gap-2" style={{ cursor: "pointer" }}>
                <input type="checkbox" className="form-check-input m-0 flex-shrink-0" checked={withMakeup} onChange={(e) => setWithMakeup(e.target.checked)} />
                <span style={{ fontSize: "13px" }}>Đã chốt ngày học bù</span>
              </label>
            )}

            {withMakeup && (
              <div className="row g-2">
                <div className="col-6">
                  <label htmlFor="mk-date" className="form-label text-secondary fw-bold mb-1" style={labelStyle}>Ngày học bù *</label>
                  <input id="mk-date" type="date" required min={today} value={makeup.specificDate} onChange={set("specificDate")} className="form-control form-control-sm rounded-3 fw-bold" />
                </div>
                <div className="col-6">
                  <label htmlFor="mk-room" className="form-label text-secondary fw-bold mb-1" style={labelStyle}>Phòng *</label>
                  <input id="mk-room" type="text" required maxLength={50} value={makeup.room} onChange={set("room")} className="form-control form-control-sm rounded-3 fw-bold" />
                </div>
                <div className="col-6">
                  <label htmlFor="mk-start" className="form-label text-secondary fw-bold mb-1" style={labelStyle}>Tiết bắt đầu *</label>
                  <input id="mk-start" type="number" min="1" max="12" required value={makeup.startPeriod} onChange={set("startPeriod")} className="form-control form-control-sm text-center fw-bold" />
                </div>
                <div className="col-6">
                  <label htmlFor="mk-end" className="form-label text-secondary fw-bold mb-1" style={labelStyle}>Tiết kết thúc *</label>
                  <input id="mk-end" type="number" min="1" max="12" required value={makeup.endPeriod} onChange={set("endPeriod")} className="form-control form-control-sm text-center fw-bold" />
                </div>
              </div>
            )}

            {error && <div role="alert" className="alert alert-danger py-2 px-3 small mb-0">{error}</div>}
          </div>

          <div className="modal-footer border-0 px-4 pt-1 pb-4 d-flex justify-content-end gap-2">
            <button type="button" onClick={onClose} disabled={busy} className="btn btn-light rounded-pill px-3 small border">Hủy</button>
            <button type="submit" disabled={busy} className={`btn rounded-pill px-4 small border-0 text-white ${onlyMakeup ? "btn-primary" : "btn-danger"}`}>
              {busy ? "Đang gửi..." : onlyMakeup ? "Lưu và báo sinh viên" : "Báo nghỉ"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CancelSessionModal;
