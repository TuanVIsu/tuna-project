// src/components/ExamPlayer.jsx
// [APP1] Làm đề trắc nghiệm trong Thư viện: vào là làm ngay, một nút "Nộp bài", nộp xong hiện điểm và lời giải.
// Kết quả từng câu gửi về máy chủ (quiz_answer_attempts) để gợi ý học tập và báo cáo tính cả bài làm đề.
import { useEffect, useRef, useState } from "react";
import { ScreenBar } from "./ScreenBar";
import { confirmAction } from "./ConfirmSheet";
import { useBackLayer } from "../services/backStack";
import { recordQuizAnswers } from "../services/aiService";

const LETTERS = ["A", "B", "C", "D"];
const SAVE_BATCH = 50; // server nhận tối đa 50 câu mỗi lần

// [EX-OPT1] Server trả đáp án trong q.options (mảng ["A. …"] hoặc {A,B,C,D})
const optionText = (q, letter, i) => {
  let opts = q.options;
  if (typeof opts === "string") {
    try {
      opts = JSON.parse(opts);
    } catch {
      opts = null;
    }
  }
  const raw = q[`option${letter}`] ?? (Array.isArray(opts) ? opts[i] : opts?.[letter]);
  return String(raw ?? "").replace(new RegExp(`^\\s*${letter}\\s*[.):]\\s*`), "").trim();
};
const correctOf = (q) => String(q.correctOption || "").trim().charAt(0).toUpperCase();

const clock = (sec) => {
  const two = (n) => String(n).padStart(2, "0");
  const h = Math.floor(sec / 3600);
  return `${h ? `${h}:` : ""}${h ? two(Math.floor((sec % 3600) / 60)) : Math.floor(sec / 60)}:${two(sec % 60)}`;
};

// Tính theo giờ kết thúc nên khóa màn hình hay chuyển ứng dụng vẫn đúng. Tách riêng để mỗi giây chỉ vẽ lại đồng hồ.
const Countdown = ({ deadline, onExpire }) => {
  const left = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  const [sec, setSec] = useState(left);
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;
  useEffect(() => {
    const id = setInterval(() => {
      const s = left();
      setSec(s);
      if (s > 0) return;
      clearInterval(id);
      expireRef.current();
    }, 1000);
    return () => clearInterval(id);
  }, [deadline]);
  return (
    <span
      role="timer"
      aria-label="Thời gian còn lại"
      className={`px-3 py-1.5 rounded-full text-[15px] font-bold tabular-nums ${sec <= 60 ? "bg-rose-600 text-white" : "bg-white text-[#0b2466]"}`}
    >
      {clock(sec)}
    </span>
  );
};

export const ExamPlayer = ({ exam, onClose }) => {
  const questions = exam.questions || [];
  const minutes = Number(exam.duration_minutes) || 0;
  const newDeadline = () => (minutes > 0 ? Date.now() + minutes * 60000 : null);

  const [deadline, setDeadline] = useState(newDeadline);
  const [answers, setAnswers] = useState({}); // { [vị trí câu]: "A" }
  const [result, setResult] = useState(null); // { correct, timeUp }
  const [saveState, setSaveState] = useState("idle"); // idle | saving | error
  const [backGuard, setBackGuard] = useState(true);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const doneRef = useRef(false);
  const unsaved = useRef([]);
  const savingRef = useRef(false);
  const bodyRef = useRef(null);

  const answered = Object.keys(answers).length;
  const left = questions.length - answered;

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaveState("saving");
    let ok = true;
    while (ok && unsaved.current.length) {
      ok = await recordQuizAnswers(unsaved.current.slice(0, SAVE_BATCH));
      if (ok) unsaved.current = unsaved.current.slice(SAVE_BATCH);
    }
    savingRef.current = false;
    setSaveState(ok ? "idle" : "error");
  };

  const finish = (timeUp = false) => {
    if (doneRef.current) return; // bấm trùng, hoặc hết giờ đúng lúc bấm nộp
    doneRef.current = true;
    const picked = answersRef.current;
    const rows = questions
      .map((q, i) => ({ subject: exam.subject_name || exam.title, questionId: q.id, selected: picked[i], isCorrect: picked[i] === correctOf(q) }))
      .filter((r) => r.selected);
    setResult({ correct: rows.filter((r) => r.isCorrect).length, timeUp });
    unsaved.current = [...unsaved.current, ...rows];
    if (unsaved.current.length) save();
  };

  // Điểm nằm trên cùng: nộp xong đưa màn hình về đầu
  useEffect(() => {
    if (result) bodyRef.current?.scrollTo({ top: 0 });
  }, [result]);

  const submit = async () => {
    if (left > 0) {
      const ok = await confirmAction({
        title: `Còn ${left} câu chưa làm`,
        message: "Câu bỏ trống tính là chưa đúng.",
        confirmText: "Nộp luôn",
        cancelText: "Làm tiếp",
      });
      if (!ok) {
        const first = questions.findIndex((_, i) => !answersRef.current[i]);
        bodyRef.current?.querySelector(`[data-q="${first}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    finish();
  };

  const restart = () => {
    doneRef.current = false;
    setAnswers({});
    setResult(null);
    setDeadline(newDeadline());
    bodyRef.current?.scrollTo({ top: 0 });
  };

  // Chỉ hỏi khi thật sự có bài đang làm dở
  const leave = async () => {
    if (!doneRef.current && Object.keys(answersRef.current).length) {
      const ok = await confirmAction({ title: "Thoát khi chưa nộp?", message: "Các câu đã chọn sẽ không được lưu.", confirmText: "Thoát", cancelText: "Làm tiếp", danger: true });
      if (!ok) return false;
    }
    onClose();
    return true;
  };
  // Nút Back của điện thoại đã gỡ lớp này khỏi lịch sử: nếu chọn làm tiếp thì gắn lại
  useBackLayer(backGuard, async () => {
    setBackGuard(false);
    if (!(await leave())) setBackGuard(true);
  });

  return (
    <div className="fixed inset-0 w-full h-full bg-[#F8FAFC] flex flex-col z-[1150]" role="dialog" aria-modal="true" aria-label={exam.title} onClick={(e) => e.stopPropagation()}>
      <ScreenBar
        title={exam.title}
        subtitle={exam.subject_name}
        onBack={leave}
        backLabel="Thoát bài làm"
        right={deadline && !result && questions.length > 0 ? <Countdown key={deadline} deadline={deadline} onExpire={() => finish(true)} /> : null}
      />

      <div ref={bodyRef} className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {questions.length === 0 && <p className="m-0 py-6 text-center text-[15px] text-slate-600">Đề này chưa có câu hỏi.</p>}

        {result && (
          <div className="card-soft p-4 text-center" role="status">
            {result.timeUp && <p className="m-0 mb-1 text-[14px] font-semibold text-rose-700">Hết giờ, bài đã tự nộp</p>}
            <p className="m-0 text-[24px] font-bold text-slate-900 leading-tight">
              Đúng {result.correct}/{questions.length} câu
            </p>
            <p className="m-0 mt-1 text-[14px] text-slate-600">
              {result.correct === questions.length ? "Bạn làm đúng hết." : "Đáp án và giải thích ở từng câu bên dưới."}
            </p>
            {saveState === "error" && (
              <button type="button" onClick={save} className="press mt-3 min-h-[44px] w-full rounded-2xl border bg-rose-50 px-3 text-[14px] font-bold text-rose-800" style={{ "--bs-border-color": "#fb7185" }}>
                Chưa lưu được kết quả. Bấm để lưu lại
              </button>
            )}
          </div>
        )}

        {questions.map((q, idx) => {
          const chosen = answers[idx];
          const correct = correctOf(q);
          return (
            <div key={q.id || idx} data-q={idx} className="card-soft p-3.5 flex flex-col gap-2.5">
              <h3 className="m-0 text-[15px] font-bold text-slate-900 leading-snug wrap-name">
                Câu {idx + 1}. {q.questionText}
              </h3>
              <div className="flex flex-col gap-2">
                {LETTERS.map((opt, i) => {
                  const text = optionText(q, opt, i);
                  if (!text) return null;
                  const picked = chosen === opt;
                  let tone = picked ? "bg-blue-50 text-[#0b2466] font-semibold" : "bg-white text-slate-800";
                  let line = picked ? "#0045ce" : "#cbd5e1";
                  let mark = null;
                  if (result && opt === correct) {
                    tone = "bg-emerald-50 text-emerald-900 font-semibold";
                    line = "#059669";
                    mark = "bi-check-circle-fill text-emerald-700";
                  } else if (result && picked) {
                    tone = "bg-rose-50 text-rose-900";
                    line = "#e11d48";
                    mark = "bi-x-circle-fill text-rose-700";
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={!!result}
                      // Bootstrap ép màu viền qua biến này; opacity 1: đã nộp vẫn đọc rõ đáp án (CSS chung làm mờ nút khóa)
                      style={{ "--bs-border-color": line, opacity: 1 }}
                      aria-pressed={picked}
                      onClick={() => setAnswers((prev) => ({ ...prev, [idx]: opt }))}
                      className={`w-full min-h-[48px] px-3 py-2.5 rounded-2xl border text-[15px] text-start leading-snug flex items-center gap-2.5 ${tone}`}
                    >
                      <b className="shrink-0">{opt}.</b>
                      <span className="wrap-name min-w-0 flex-1">{text}</span>
                      {mark && <i className={`bi ${mark} shrink-0`} aria-hidden="true"></i>}
                    </button>
                  );
                })}
              </div>
              {result && (!chosen || q.explanation) && (
                <p className="m-0 text-[14px] text-slate-700 leading-relaxed wrap-name">
                  {!chosen && <b className="text-rose-700">Bạn chưa chọn. </b>}
                  {q.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-3.5 pt-3 flex gap-2.5" style={{ paddingBottom: "max(var(--sab, 0px), 12px)" }}>
        {result || questions.length === 0 ? (
          <>
            {result && (
              <button type="button" onClick={restart} disabled={saveState === "saving"} className="press flex-1 h-12 rounded-2xl border border-slate-300 bg-white text-slate-800 text-[15px] font-bold disabled:opacity-60">
                Làm lại
              </button>
            )}
            <button type="button" onClick={onClose} className="press flex-1 h-12 rounded-2xl border-0 bg-[#0045ce] text-white text-[15px] font-bold">
              Xong
            </button>
          </>
        ) : (
          <button type="button" onClick={submit} className="press flex-1 h-12 rounded-2xl border-0 bg-[#0045ce] text-white text-[15px] font-bold">
            Nộp bài ({answered}/{questions.length} câu)
          </button>
        )}
      </div>
    </div>
  );
};

export default ExamPlayer;
