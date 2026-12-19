# AI Marketing Pro — Desktop App

Ứng dụng Desktop (Electron + React + TypeScript + SQLite cục bộ) tích hợp **Google Gemini API (BYOK)** để tự động lên kịch bản/viết bài và **tự động đăng bài lên Facebook Fanpage** (hỗ trợ cả **Facebook Graph API chính thức** và **chế độ Test/Mock**).

## Tính năng chính
- **Bảng điều khiển (Dashboard)** giao diện Dark Mode chuẩn Desktop native (Custom Titlebar, Sidebar thu gọn, Command Palette `Ctrl+K`).
- **12 AI Agents chuyên biệt** chạy bằng `@google/genai` (mặc định `gemini-4-hydrogen`, tùy chọn `gemini-4-neon`, `gemini-3.5-flash-lite`).
- **Tạo nội dung AI Studio**: Chọn Agent → sinh kịch bản/bài đăng Facebook → xem trước bài đăng → Lưu nháp / Đẩy Phê duyệt / Lên lịch / Đăng ngay.
- **Phê duyệt nội dung (Human-in-the-Loop)**: Duyệt hoặc Từ chối trực tiếp ngay trên Dashboard hoặc trong Kho nội dung.
- **Lịch đăng bài tự động (Auto-Post Scheduler)**: Quét mỗi 30 giây trong Electron Main Process, tự động đăng các bài đến hạn và hiển thị thông báo hệ điều hành.
- **Bảo mật Desktop**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, mã hóa Gemini API Key và Facebook Page Access Token bằng Windows DPAPI (`electron.safeStorage`).

## Cách chạy ứng dụng

```bash
# Cài đặt thư viện (nếu chưa cài)
npm install

# Kiểm tra TypeScript & Build
npm run typecheck
npm run build

# Khởi chạy ứng dụng Desktop
npm start

# Hoặc chạy chế độ phát triển (Hot Reload)
npm run dev

# Đóng gói bộ cài Windows (.exe)
npm run package:win
```

## Cấu hình nhanh
1. **Google Gemini API Key**: Mở mục **Hệ thống → Cấu hình**, nhập Gemini API Key từ Google AI Studio và bấm lưu (khóa được mã hóa cục bộ). Nếu chưa nhập khóa, ứng dụng tự động cung cấp bản xem trước Demo để bạn test luồng duyệt & đăng bài.
2. **Facebook Fanpage**: Mở mục **Kênh mạng xã hội → Facebook**:
   - **Chế độ Test / Mock**: Chạy thử toàn bộ quy trình đăng bài & lịch tự động ngay lập tức.
   - **Chế độ Live (Graph API)**: Nhập `Page ID` và `Page Access Token` có quyền `pages_manage_posts`, bấm **Kiểm tra kết nối** để đăng bài thật lên Fanpage.
