# Chế độ AI Autopilot 24/7 trên Cloud (Tắt máy tính vẫn tự đăng bài)

Thư mục này chứa kịch bản tự động chạy trên **GitHub Actions (Miễn phí 100%)** giúp AI Gemini tự viết bài mới và tự đăng lên Fanpage **Bánh Nhà Làm** vào **09:00 sáng** và **19:30 tối** hàng ngày (kể cả khi bạn tắt máy tính hoàn toàn).

## Cách kích hoạt trong 3 phút

### Bước 1: Đưa dự án lên 1 Private Repo trên GitHub
1. Tạo 1 repository **Private** mới trên [github.com/new](https://github.com/new) (VD: `banh-nha-lam-autopilot`).
2. Push thư mục `ai-marketing-pro-desktop` lên repo đó.

### Bước 2: Lưu 3 khóa bí mật (GitHub Secrets)
Vào repo trên GitHub → **Settings → Secrets and variables → Actions → New repository secret**, thêm 3 biến:
1. `GEMINI_API_KEY`: Google Gemini API Key của bạn.
2. `FB_PAGE_ID`: `1879155952414011` (ID Fanpage Bánh Nhà Làm).
3. `FB_PAGE_ACCESS_TOKEN`: **Long-lived Page Access Token** (không hết hạn — xem cách đổi bên dưới).

### Bước 3: Chạy thử ngay trên Cloud
1. Vào tab **Actions** trên GitHub → chọn **Facebook AI Autopilot 24/7**.
2. Bấm **Run workflow** → có thể bật `dry_run = true` để test sinh bài trước, hoặc để `false` để đăng thật lên Fanpage!
3. Từ đó trở đi, GitHub tự chạy đúng **09:00** và **19:30** mỗi ngày kể cả khi bạn tắt máy tính.

---

## Cách đổi sang Page Access Token vĩnh viễn (không hết hạn sau 1 giờ)
1. Lấy **App ID** và **App Secret** tại Meta for Developers → ứng dụng `banhnhalaam` → **Cài đặt ứng dụng → Thông tin cơ bản**.
2. Mở [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/), dán **User Access Token** ngắn hạn vào → bấm **Extend Access Token** (mở rộng sang 60 ngày).
3. Dùng User Token 60 ngày đó gọi `GET /me/accounts` trên Graph API Explorer → `access_token` của Fanpage trả về lúc này là **Never-expiring Page Access Token (vĩnh viễn)**!

---

## Tự động đăng Video 9:16 song song lên Facebook & TikTok (`video-autopilot.yml`)
- **Lịch chạy mặc định:** `11:00 trưa` và `19:00 tối` (giờ Việt Nam) mỗi ngày.
- **Facebook Video:** Tự động dùng chung `FB_PAGE_ID` + `FB_PAGE_ACCESS_TOKEN`, chạy ngay không cần cài thêm gì.
- **TikTok Content Posting API (tùy chọn):**
  1. Tạo App tại [developers.tiktok.com](https://developers.tiktok.com/) → bật sản phẩm **Content Posting API** (quyền `video.upload`, `video.publish`).
  2. Lấy `Access Token` và thêm vào GitHub Secrets với tên **`TIKTOK_ACCESS_TOKEN`**.
  3. Mặc định sẽ đẩy video vào **Hộp thư nháp TikTok (Inbox/Draft)** (chạy được ngay khi App chưa Audit). Sau khi TikTok duyệt App (Audited), thêm Secret `TIKTOK_DIRECT_POST` = `true` để đăng thẳng Công khai!
