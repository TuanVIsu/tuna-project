"""Tải toàn bộ dữ liệu CSDL TUNA (PostgreSQL / Supabase) về một file Excel.

- Mỗi bảng trong schema public là một sheet; sheet đầu "Tổng quan" ghi số dòng từng bảng.
- Kết nối ở chế độ CHỈ ĐỌC: script không thể sửa hay xóa dữ liệu.
- Chuỗi kết nối lấy từ biến môi trường TUNA_DB_URL (không ghi mật khẩu vào code).
- Mặc định ẩn password_hash, otp_code và ảnh nhị phân; thêm --khong-an để lấy nguyên văn.

Chạy:
    PowerShell:  $env:TUNA_DB_URL = "postgresql://user:pass@host:5432/postgres"
    CMD:         set TUNA_DB_URL=postgresql://user:pass@host:5432/postgres
    python tuna_python/xuat_excel.py [--out file.xlsx] [--khong-an]
Cài thư viện: pip install -r tuna_python/requirements-xuat-excel.txt
"""
import argparse
import datetime as dt
import json
import os
import sys
from decimal import Decimal

import psycopg2
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

VN_TZ = dt.timezone(dt.timedelta(hours=7))
MAX_ROWS = 1_048_575  # giới hạn dòng của 1 sheet Excel, trừ dòng tiêu đề
MAX_CELL = 32_767  # giới hạn ký tự của 1 ô Excel
SENSITIVE = {("users", "password_hash"), ("users", "otp_code")}
HEADER_FILL = PatternFill("solid", fgColor="1E293B")
HEADER_FONT = Font(bold=True, color="FFFFFF")


def to_cell(value, table, column, hide):
    """Đổi giá trị PostgreSQL sang giá trị Excel ghi được."""
    if value is None:
        return None
    if hide and (table, column) in SENSITIVE:
        return "***"
    if isinstance(value, (bytes, bytearray, memoryview)):
        size = len(bytes(value))
        return f"<ảnh {size} byte>" if hide else bytes(value).hex()
    if isinstance(value, dt.datetime):
        if value.tzinfo is not None:
            value = value.astimezone(VN_TZ).replace(tzinfo=None)  # Excel không nhận múi giờ
        return value
    if isinstance(value, (dt.date, dt.time, bool, int, float)):
        return value
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (dict, list)):
        value = json.dumps(value, ensure_ascii=False)
    text = str(value)
    # Bỏ ký tự điều khiển mà Excel không lưu được (trừ tab / xuống dòng)
    text = "".join(ch for ch in text if ch in "\t\n\r" or ord(ch) >= 32)
    if len(text) > MAX_CELL:
        text = text[: MAX_CELL - 20] + " …[đã cắt bớt]"
    return text


def list_tables(cur):
    cur.execute(
        """SELECT table_name FROM information_schema.tables
           WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
           ORDER BY table_name"""
    )
    return [r[0] for r in cur.fetchall()]


def primary_key(cur, table):
    cur.execute(
        """SELECT a.attname FROM pg_index i
           JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
           WHERE i.indrelid = %s::regclass AND i.indisprimary
           ORDER BY array_position(i.indkey, a.attnum)""",
        (f'public."{table}"',),
    )
    return [r[0] for r in cur.fetchall()]


def export_table(conn, ws, table, hide):
    """Ghi 1 bảng vào sheet; trả về (số dòng đã ghi, bị cắt do vượt giới hạn Excel?)."""
    with conn.cursor() as meta:
        pk = primary_key(meta, table)
    order = ", ".join(f'"{c}"' for c in pk) if pk else "1"
    # Cursor phía server: đọc từng lô, bảng lớn không làm đầy bộ nhớ
    with conn.cursor(name=f"xuat_{table}") as cur:
        cur.itersize = 2000
        cur.execute(f'SELECT * FROM public."{table}" ORDER BY {order}')
        rows = cur.fetchmany(cur.itersize)  # cursor có tên chỉ có description sau lần đọc đầu
        columns = [d[0] for d in cur.description]
        ws.append(columns)
        count, truncated = 0, False
        widths = [len(c) for c in columns]
        for row in _rows(cur, rows):
            if count >= MAX_ROWS:
                truncated = True
                break
            values = [to_cell(v, table, c, hide) for v, c in zip(row, columns)]
            ws.append(values)
            count += 1
            if count <= 500:  # đo bề rộng cột trên 500 dòng đầu là đủ
                for i, v in enumerate(values):
                    if v is not None:
                        widths[i] = max(widths[i], min(60, len(str(v))))
    for cell in ws[1]:
        cell.fill, cell.font = HEADER_FILL, HEADER_FONT
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = max(8, w + 2)
    ws.freeze_panes = "A2"
    if columns:
        ws.auto_filter.ref = f"A1:{get_column_letter(len(columns))}{count + 1}"
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            if isinstance(cell.value, dt.datetime):
                cell.number_format = "dd/mm/yyyy hh:mm:ss"
            elif isinstance(cell.value, dt.date):
                cell.number_format = "dd/mm/yyyy"
    return count, truncated


def _rows(cur, first_batch):
    """Lần lượt trả từng dòng, đọc thêm từng lô từ cursor phía server."""
    batch = first_batch
    while batch:
        yield from batch
        batch = cur.fetchmany(cur.itersize)


def main():
    parser = argparse.ArgumentParser(description="Tải toàn bộ dữ liệu CSDL TUNA về Excel (chỉ đọc).")
    parser.add_argument("--out", help="Tên file Excel đầu ra (mặc định tuna_du_lieu_YYYYMMDD_HHMM.xlsx)")
    parser.add_argument("--khong-an", action="store_true", help="Không ẩn mật khẩu băm, mã OTP, ảnh nhị phân")
    args = parser.parse_args()
    # Console Windows (cp1252/cp437) không in được tiếng Việt -> in UTF-8, ký tự lạ thay bằng '?'
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    url = os.environ.get("TUNA_DB_URL", "").strip()
    if not url:
        sys.exit("Thiếu biến môi trường TUNA_DB_URL (chuỗi kết nối PostgreSQL/Supabase). Xem hướng dẫn đầu file.")

    now = dt.datetime.now(VN_TZ)
    out = args.out or f"tuna_du_lieu_{now:%Y%m%d_%H%M}.xlsx"
    hide = not args.khong_an

    try:
        conn = psycopg2.connect(url, connect_timeout=15)
    except psycopg2.OperationalError as e:
        # Không in chuỗi kết nối (có mật khẩu)
        sys.exit(f"Không kết nối được CSDL: {str(e).strip().splitlines()[0]}")
    conn.set_session(readonly=True)  # mọi lệnh ghi đều bị PostgreSQL từ chối

    wb = Workbook()
    summary = wb.active
    summary.title = "Tổng quan"
    summary.append(["Bảng", "Số dòng đã xuất", "Ghi chú"])
    total = 0
    try:
        with conn.cursor() as cur:
            tables = list_tables(cur)
        if not tables:
            sys.exit("Schema public không có bảng nào.")
        for table in tables:
            ws = wb.create_sheet(title=table[:31])  # tên sheet tối đa 31 ký tự
            count, truncated = export_table(conn, ws, table, hide)
            note = "Vượt giới hạn dòng của Excel, chỉ xuất 1.048.575 dòng đầu" if truncated else ""
            summary.append([table, count, note])
            total += count
            print(f"  {table:<28} {count:>8} dòng{'  (đã cắt)' if truncated else ''}")
    finally:
        conn.rollback()
        conn.close()

    summary.append([])
    summary.append(["Tổng", total, f"{len(tables)} bảng"])
    summary.append(["Thời điểm xuất", now.strftime("%d/%m/%Y %H:%M:%S"), "Giờ Việt Nam"])
    summary.append(["Dữ liệu nhạy cảm", "Đã ẩn" if hide else "KHÔNG ẩn", "password_hash, otp_code, ảnh nhị phân"])
    for cell in summary[1]:
        cell.fill, cell.font = HEADER_FILL, HEADER_FONT
    summary.column_dimensions["A"].width = 28
    summary.column_dimensions["B"].width = 20
    summary.column_dimensions["C"].width = 60
    summary.freeze_panes = "A2"
    for row in summary.iter_rows(min_row=2, max_col=1):
        for cell in row:
            cell.alignment = Alignment(vertical="top")

    wb.save(out)
    print(f"Đã lưu {total} dòng của {len(tables)} bảng vào {os.path.abspath(out)}")


if __name__ == "__main__":
    main()
