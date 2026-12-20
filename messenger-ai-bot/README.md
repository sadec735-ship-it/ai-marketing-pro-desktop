# Bánh Nhà Làm — Messenger AI Chatbot (24/7 Miễn phí trên Cloudflare Workers)

Chatbot AI sử dụng **Google Gemini** kết nối chính thức với **Facebook Messenger Webhook**, tự động đọc thực đơn & bảng giá trực tiếp từ `https://banhgionhalam.com/menu-config.json` để tư vấn, tính tổng tiền và chốt đơn 24/7.

## Cách triển khai miễn phí 100% (mất 3 phút)

### Bước 1: Đăng nhập & Deploy lên Cloudflare Workers
Chạy lệnh trong PowerShell tại thư mục `messenger-ai-bot`:
```powershell
npx wrangler login
npx wrangler deploy
```
Sau khi deploy xong, Cloudflare sẽ cấp cho bạn 1 đường dẫn HTTPS dạng:
`https://banh-nha-lam-bot.<ten-tai-khoan>.workers.dev`

### Bước 2: Cài đặt 3 biến bí mật (Secrets)
```powershell
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put FB_PAGE_ACCESS_TOKEN
npx wrangler secret put VERIFY_TOKEN
```
*(Gợi ý `VERIFY_TOKEN`: gõ `banhnhalam2026`)*

### Bước 3: Gắn Webhook vào Meta App (`banhnhalaam`)
1. Vào https://developers.facebook.com/apps/ → chọn App **`banhnhalaam`** → thêm sản phẩm **Messenger**.
2. Ở mục **Cấu hình Webhook**:
   - **Callback URL:** `https://banh-nha-lam-bot.<ten-tai-khoan>.workers.dev/webhook`
   - **Verify Token:** `banhnhalam2026`
3. Tích đăng ký sự kiện **`messages`** cho Fanpage **Bánh Nhà Làm** → Bấm **Xác minh và lưu** là Bot chạy ngay!
