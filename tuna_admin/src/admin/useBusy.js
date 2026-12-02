// src/admin/useBusy.js
// [F2] Theo dõi các thao tác đang gọi API để khóa nút và chặn gửi trùng (bấm 2 lần, nhấn Enter liên tục).
// Dùng ref để chặn đồng bộ ngay lần bấm thứ 2, state để render lại trạng thái disabled/spinner.
import { useCallback, useRef, useState } from "react";

export const useBusy = () => {
  const running = useRef(new Set());
  const [busyKeys, setBusyKeys] = useState([]);

  const run = useCallback(async (key, fn) => {
    if (running.current.has(key)) return undefined;
    running.current.add(key);
    setBusyKeys([...running.current]);
    try {
      return await fn();
    } finally {
      running.current.delete(key);
      setBusyKeys([...running.current]);
    }
  }, []);

  const isBusy = useCallback((key) => busyKeys.includes(key), [busyKeys]);

  return { run, isBusy };
};
