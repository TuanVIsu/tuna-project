# TUNA web (sinh viên)

Ứng dụng web cho sinh viên: React 18 + Vite 5, Tailwind 3 + Bootstrap 5. Bản Zalo Mini App đã gỡ (ZALO-RM1).

## Chạy và build

```bash
npm install
cp .env.example .env     # điền VITE_API_BASE (bỏ trống = server Render) và VITE_GOOGLE_CLIENT_ID
npm run dev              # http://localhost:3001
npm run build            # ra thư mục dist-web/ (đưa lên Render Static Site)
```

`npm run dev:web` và `npm run build:web` vẫn dùng được (tên cũ, chạy y như trên).

## Đăng nhập

Sinh viên đăng nhập bằng tài khoản Google email trường. Địa chỉ web phải có trong
*Authorized JavaScript origins* của OAuth Client (Google Cloud Console).
