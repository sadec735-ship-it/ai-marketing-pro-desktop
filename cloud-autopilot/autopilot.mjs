import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-4-neon'];

function parseArgs() {
  const args = process.argv.slice(2);
  return {
    dryRun: args.includes('--dry-run') || process.env.DRY_RUN === 'true',
    customTopic: process.env.CUSTOM_TOPIC?.trim() || '',
  };
}

function loadConfig() {
  const filePath = path.join(__dirname, 'topics.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function getVietnamSlotInfo() {
  const vnHour = (new Date().getUTCHours() + 7) % 24;
  if (vnHour < 9) return { slot: 0, label: 'Bữa sáng sớm (07:00) — mẻ bánh giò nóng đầu ngày' };
  if (vnHour < 13) return { slot: 1, label: 'Gần trưa (10:30) — đặt nhóm văn phòng giao nóng bữa trưa' };
  if (vnHour < 16) return { slot: 2, label: 'Xế chiều (14:30) — nạp năng lượng chống đói buổi chiều' };
  if (vnHour < 19) return { slot: 3, label: 'Tan làm (17:30) — mua về ăn tối gọn nhẹ ấm bụng cho cả nhà' };
  return { slot: 4, label: 'Buổi tối (20:30) — ăn đêm nóng hổi hoặc đặt trước cho mẻ sáng mai' };
}

function pickTopic(config, customTopic) {
  const slotInfo = getVietnamSlotInfo();
  if (customTopic) {
    return { topic: customTopic, format: 'facebook_post', imageUrl: '', slotLabel: slotInfo.label };
  }
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86_400_000);
  const index = (dayOfYear * 5 + slotInfo.slot) % config.topics.length;
  return { ...config.topics[index], slotLabel: slotInfo.label };
}

async function generatePostWithGemini(apiKey, config, item) {
  const client = new GoogleGenAI({ apiKey });
  const todayVN = new Date().toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const phone = (process.env.BRAND_PHONE || config.brandPhone || '0765361431').trim();
  const websiteUrl = 'https://banhgionhalam.com';
  const systemInstruction = [
    'Bạn là chuyên gia Copywriting Facebook ẩm thực Việt Nam cho thương hiệu Bánh Nhà Làm (chuyên Bánh Giò Nóng).',
    `Thương hiệu: ${config.brandName} — ${config.brandDescription}`,
    `Hotline / Zalo đặt hàng BẮT BUỘC: ${phone}. Luôn kết thúc bài bằng 2 dòng:\n"Hotline / Zalo đặt hàng: ${phone}"\n"Đặt bánh online & Xem thực đơn: ${websiteUrl}".`,
    `Giọng điệu: ${config.brandTone}`,
    `Khách hàng mục tiêu: ${config.targetAudience}`,
    'Phong cách viết CHUẨN MẪU:',
    '- 2 dòng mở đầu tự nhiên, ấm áp gợi cảm giác thèm ăn theo đúng khung giờ & ngày hôm nay.',
    '- Thân bài dùng 3-4 gạch đầu dòng "-" rõ ràng, ngắn gọn: vỏ bánh bột gạo đánh tay mềm mướt; nhân thịt băm tươi xào nấm mèo giòn sần sật; 2 trứng cút béo bùi; cam kết chuẩn 3 KHÔNG (Không chất bảo quản - Không hàn the - Không phẩm màu, gói lá chuối tươi mỗi ngày).',
    '- 1 câu kêu gọi hành động (CTA) gần gũi + dòng "Hotline / Zalo đặt hàng: ' + phone + '".',
    'Trả về đúng định dạng JSON hợp lệ (không bọc markdown ```): {"title":"Tiêu đề ngắn","body":"Nội dung bài đăng tiếng Việt","hashtags":"#BanhGioNong #BanhNhaLam #BanhGioThuCong #AnSangNgon #DoAnXeChieu #BanhGioLaChuoi"}',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    `Ngày đăng: ${todayVN}`,
    `Khung giờ đăng bài: ${item.slotLabel || 'Trong ngày'}`,
    `Định dạng: ${item.format}`,
    `Chủ đề chính: ${item.topic}`,
    'Hãy viết mới hoàn toàn, sáng tạo, khác biệt với các bài trước đó và đánh đúng tâm lý thèm ăn ở khung giờ này.',
  ].join('\n');

  let lastError = null;
  for (const model of MODELS) {
    try {
      console.log(`[AI] Calling Gemini model: ${model}...`);
      const interaction = await client.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
      });
      const raw = (interaction.output_text ?? '').trim();
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
      try {
        const parsed = JSON.parse(cleaned);
        return {
          model,
          title: parsed.title || item.topic,
          body: parsed.body || cleaned,
          hashtags: parsed.hashtags || `#${config.brandName.replace(/\s+/g, '')}`,
        };
      } catch {
        return {
          model,
          title: item.topic,
          body: cleaned,
          hashtags: `#${config.brandName.replace(/\s+/g, '')} #Facebook`,
        };
      }
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[AI] Model ${model} failed: ${msg}`);
      if (!/503|429|high demand|overloaded|unavailable/i.test(msg)) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw lastError || new Error('Tất cả model Gemini đều tạm thời bận.');
}

async function resolvePageAccessToken(pageId, token) {
  try {
    const res = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}?fields=access_token&access_token=${encodeURIComponent(token)}`
    );
    const data = await res.json();
    if (res.ok && data.access_token) return data.access_token;
  } catch {
    // fallback to provided token
  }
  return token;
}

async function publishToFacebook(pageId, token, message, imageUrl) {
  const effectiveToken = await resolvePageAccessToken(pageId, token);
  const hasImage = Boolean(imageUrl && /^https?:\/\//i.test(imageUrl));
  const endpoint = hasImage
    ? `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}/photos`
    : `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}/feed`;

  const params = new URLSearchParams();
  params.set('access_token', effectiveToken);
  if (hasImage) {
    params.set('url', imageUrl);
    params.set('caption', message);
  } else {
    params.set('message', message);
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook Graph API Error: ${data.error?.message || `HTTP ${res.status}`}`);
  }
  return data.post_id || data.id;
}

async function main() {
  const { dryRun, customTopic } = parseArgs();
  const config = loadConfig();
  const item = pickTopic(config, customTopic);

  console.log(`[Autopilot] Brand: ${config.brandName} | DryRun: ${dryRun}`);
  console.log(`[Autopilot] Selected Topic: ${item.topic}`);

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const fbPageId = process.env.FB_PAGE_ID?.trim();
  const fbToken = process.env.FB_PAGE_ACCESS_TOKEN?.trim();

  if (!geminiKey) {
    if (dryRun) {
      console.log('[DryRun] Không có GEMINI_API_KEY trong env — kiểm tra cấu trúc script & topics.json thành công!');
      return;
    }
    throw new Error('Thiếu biến môi trường GEMINI_API_KEY.');
  }

  const generated = await generatePostWithGemini(geminiKey, config, item);
  const phone = (process.env.BRAND_PHONE || config.brandPhone || '').trim();
  const websiteUrl = 'https://banhgionhalam.com';
  const normPhone = phone.replace(/[\s.-]/g, '');
  const hasPhone = normPhone && generated.body.replace(/[\s.-]/g, '').includes(normPhone);
  let finalBody =
    phone && !hasPhone ? `${generated.body.trim()}\n\n📞 Hotline / Zalo đặt bánh nhanh: ${phone}` : generated.body.trim();
  if (!finalBody.includes('banhgionhalam.com')) {
    finalBody = `${finalBody}\n🌐 Xem thực đơn & Đặt bánh online: ${websiteUrl}`;
  }
  const fullMessage = [finalBody, generated.hashtags.trim()].filter(Boolean).join('\n\n');

  console.log(`\n=== BÀI VIẾT AI SINH RA (${generated.model}) ===\n${fullMessage}\n====================================\n`);

  if (dryRun) {
    console.log('[DryRun] Bỏ qua bước đăng thật lên Facebook.');
    return;
  }

  if (!fbPageId || !fbToken) {
    throw new Error('Thiếu biến môi trường FB_PAGE_ID hoặc FB_PAGE_ACCESS_TOKEN.');
  }

  const postId = await publishToFacebook(fbPageId, fbToken, fullMessage, item.imageUrl);
  console.log(`[Facebook] Đăng bài thành công! Post ID: ${postId}`);
}

main().catch((err) => {
  console.error('[Autopilot FAILED]', err);
  process.exit(1);
});
