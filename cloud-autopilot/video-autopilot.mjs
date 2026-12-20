import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const GRAPH_VIDEO_BASE = 'https://graph-video.facebook.com/v21.0';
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

function listBanhGioImages() {
  const imgDir = path.join(__dirname, 'images');
  const files = fs
    .readdirSync(imgDir)
    .filter((f) => /^banh-gio-\d+\.(jpg|jpeg|png)$/i.test(f))
    .sort()
    .map((f) => path.join(imgDir, f));

  if (files.length === 0) {
    throw new Error('Không tìm thấy ảnh Bánh Giò Nóng trong cloud-autopilot/images.');
  }
  // Rotate starting image by day/hour so each daily video opens with a different hero shot
  const shift = (new Date().getDate() + new Date().getUTCHours()) % files.length;
  return [...files.slice(shift), ...files.slice(0, shift)];
}

async function synthesizeVoiceover(voiceText) {
  const voicePath = path.join(os.tmpdir(), `banh-gio-voice-${Date.now()}.mp3`);
  const cleanText = voiceText
    .replace(/[#*_~`]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  try {
    console.log('[TTS] Generating Vietnamese voiceover (vi-VN-HoaiMyNeural)...');
    await execFileAsync(
      'edge-tts',
      ['--voice', 'vi-VN-HoaiMyNeural', '--rate=+5%', '--text', cleanText, '--write-media', voicePath],
      { timeout: 60_000 }
    );
    if (fs.existsSync(voicePath) && fs.statSync(voicePath).size > 1000) {
      console.log(`[TTS] Voiceover ready: ${voicePath}`);
      return voicePath;
    }
  } catch (err) {
    console.warn('[TTS] edge-tts unavailable, rendering video without voiceover:', err instanceof Error ? err.message : err);
  }
  return null;
}

async function getAudioDurationSec(audioPath) {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', audioPath],
      { timeout: 15_000 }
    );
    const parsed = parseFloat(stdout.trim());
    if (Number.isFinite(parsed) && parsed > 5) return parsed;
  } catch {
    // fallback
  }
  return 38;
}

async function renderReelVideo(images, voicePath) {
  const outPath = path.join(os.tmpdir(), `banh-gio-reel-${Date.now()}.mp4`);
  const fadeDur = 0.5;
  const audioDur = voicePath ? await getAudioDurationSec(voicePath) : images.length * 3.2;
  const targetTotal = Math.max(audioDur + 1.0, images.length * 3.0);
  const clipDur = Number(((targetTotal + fadeDur * (images.length - 1)) / images.length).toFixed(2));

  const args = ['-y'];
  for (const img of images) {
    args.push('-i', img);
  }
  if (voicePath) {
    args.push('-i', voicePath);
  }

  const filters = [];
  for (let i = 0; i < images.length; i++) {
    filters.push(
      `[${i}:v]scale=1200:2134:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0012,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.round(clipDur * 30)}:s=1080x1920:fps=30,setsar=1,format=yuv420p[v${i}]`
    );
  }

  let prevLabel = 'v0';
  for (let i = 1; i < images.length; i++) {
    const offset = Number((i * (clipDur - fadeDur)).toFixed(2));
    const nextLabel = i === images.length - 1 ? 'vout' : `xf${i}`;
    filters.push(
      `[${prevLabel}][v${i}]xfade=transition=fade:duration=${fadeDur}:offset=${offset}[${nextLabel}]`
    );
    prevLabel = nextLabel;
  }

  const mapLabel = images.length === 1 ? '[v0]' : '[vout]';
  args.push('-filter_complex', filters.join(';'), '-map', mapLabel);

  if (voicePath) {
    args.push('-map', `${images.length}:a`, '-c:a', 'aac', '-b:a', '128k', '-shortest');
  }

  args.push(
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '21',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    outPath
  );

  console.log(`[FFmpeg] Rendering 9:16 Full HD Reel from ${images.length} images${voicePath ? ' + Vietnamese voiceover' : ''}...`);
  await execFileAsync('ffmpeg', args, { timeout: 180_000 });
  const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
  console.log(`[FFmpeg] Done: ${outPath} (${sizeMb} MB)`);
  return outPath;
}

async function generateScriptAndCaption(apiKey, config, customTopic) {
  const phone = (process.env.BRAND_PHONE || config.brandPhone || '0765361431').trim();
  const spacedPhone = phone.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3');
  const vnHour = (new Date().getUTCHours() + 7) % 24;
  const mealContext = vnHour < 14 ? 'bữa sáng và trưa nóng hổi' : 'bữa xế chiều và tối ấm bụng';

  const systemInstruction = [
    'Bạn là chuyên gia làm Video Reels Facebook & TikTok ẩm thực Việt Nam cho thương hiệu Bánh Nhà Làm (chuyên Bánh Giò Nóng).',
    `Thương hiệu: ${config.brandName} — ${config.brandDescription}`,
    `Hotline / Zalo đặt bánh BẮT BUỘC: ${phone}.`,
    'Trả về đúng định dạng JSON hợp lệ (không bọc markdown ```) gồm 2 trường:',
    `1. "voiceover": Lời đọc thuyết minh tiếng Việt DÀI, CUỐN HÚT khoảng 105-130 từ (~35-42 giây đọc tự nhiên), giọng review đồ ăn ấm áp, kể chi tiết từng cảm giác: mở xửng hấp nghi ngút khói, bóc lớp lá chuối xanh thơm lừng, vỏ bánh bột gạo đánh tay mềm mướt không cứng, xẻ đôi lộ nhân thịt băm tươi xào nấm mèo giòn sần sật và 2 quả trứng cút béo bùi, cam kết 3 KHÔNG (không chất bảo quản, không hàn the, không phẩm màu), và kết thúc bằng lời mời gọi đặt hàng đọc rõ số hotline ${spacedPhone}. KHÔNG chứa emoji, KHÔNG chứa dấu gạch đầu dòng hay hashtag trong voiceover.`,
    `2. "caption": Bài đăng kèm video Facebook Reels & TikTok chuẩn bố cục có gạch đầu dòng rõ ràng, kết thúc bằng:\n"Hotline / Zalo đặt hàng: ${phone}"\n"Đặt bánh online: https://banhgionhalam.com"\nvà bộ hashtag #BanhGioNong #BanhNhaLam #BanhGioThuCong #Reels #TikTokFood.`,
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = customTopic
    ? `Viết lời thoại voiceover dài 35-42 giây và caption cho video Bánh Giò Nóng về chủ đề: ${customTopic}`
    : `Viết lời thoại voiceover dài 35-42 giây và caption thật hấp dẫn cho video Bánh Giò Nóng gói lá chuối tươi, nhân thịt băm nấm mèo và 2 trứng cút phục vụ ${mealContext}.`;

  const client = new GoogleGenAI({ apiKey });
  let voiceover = '';
  let caption = '';

  for (const model of MODELS) {
    try {
      const interaction = await client.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: prompt,
        store: false,
      });
      const raw = (interaction.output_text ?? '').trim();
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
      try {
        const parsed = JSON.parse(cleaned);
        voiceover = (parsed.voiceover || '').trim();
        caption = (parsed.caption || '').trim();
      } catch {
        caption = cleaned;
      }
      console.log(`[AI] Voiceover & caption generated by ${model}`);
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[AI] ${model} failed: ${msg}`);
      if (!/503|429|high demand|overloaded|unavailable/i.test(msg)) throw err;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }

  if (!voiceover) {
    voiceover = `Cả nhà ơi, sáng nay hay xế chiều se lạnh mà được cầm trên tay một chiếc Bánh Giò Nóng vừa ra lò tại Bánh Nhà Làm thì còn gì tuyệt vời bằng! Vừa mở lớp lá chuối xanh tươi là hương thơm nghi ngút khói lan tỏa ngay lập tức. Lớp vỏ bánh được làm từ bột gạo chọn lọc, đánh tay tỉ mỉ mỗi sáng nên cực kỳ mềm mướt, dẻo thơm mà không hề bị cứng. Xẻ đôi chiếc bánh ra là phần nhân đầy ú ụ, ngập tràn thịt băm tươi xào đậm đà cùng nấm mèo giòn sần sật, đặc biệt mỗi chiếc bánh đều có sẵn hai quả trứng cút béo bùi ăn hoài không ngán. Nhà em cam kết chuẩn ba không: không chất bảo quản, không hàn the, không phẩm màu, gói mới mỗi ngày bằng lá chuối tươi. Gọi ngay hoặc nhắn Zalo số ${spacedPhone} để đặt Bánh Giò Nóng giao tận tay nhé cả nhà ơi!`;
  }
  if (!caption) {
    caption = `🥟 BÁNH GIÒ NÓNG NHÀ LÀM — GÓI LÁ CHUỐI TƯƠI, NHÂN THỊT NẤM & 2 TRỨNG CÚT!\nVừa bóc lá đã thơm nghi ngút khói, vỏ mềm mịn tan nhẹ trong miệng.\n#BanhGioNong #BanhNhaLam #Reels #TikTokFood`;
  }

  const websiteUrl = 'https://banhgionhalam.com';
  const normPhone = phone.replace(/[\s.-]/g, '');
  if (phone && !caption.replace(/[\s.-]/g, '').includes(normPhone)) {
    caption = `${caption}\n📞 Hotline / Zalo đặt bánh nhanh: ${phone}`;
  }
  if (!caption.includes('banhgionhalam.com')) {
    caption = `${caption}\n🌐 Đặt bánh online: ${websiteUrl}`;
  }
  return { voiceover, caption };
}

async function resolvePageAccessToken(pageId, token) {
  try {
    const res = await fetch(
      `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}?fields=access_token&access_token=${encodeURIComponent(token)}`
    );
    const data = await res.json();
    if (res.ok && data.access_token) return data.access_token;
  } catch {
    // ignore
  }
  return token;
}

async function publishVideoToFacebook(pageId, token, videoPath, caption) {
  const effectiveToken = await resolvePageAccessToken(pageId, token);
  const buffer = fs.readFileSync(videoPath);
  const form = new FormData();
  form.append('access_token', effectiveToken);
  form.append('description', caption);
  form.append('source', new Blob([buffer], { type: 'video/mp4' }), path.basename(videoPath));

  const res = await fetch(`${GRAPH_VIDEO_BASE}/${encodeURIComponent(pageId)}/videos`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Facebook Video API Error: ${data.error?.message || `HTTP ${res.status}`}`);
  }
  return data.id;
}

async function resolveFreshTikTokToken() {
  const refreshToken = process.env.TIKTOK_REFRESH_TOKEN?.trim();
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  const fallbackToken = process.env.TIKTOK_ACCESS_TOKEN?.trim() || '';

  if (refreshToken && clientKey && clientSecret) {
    try {
      console.log('[TikTok] Auto-refreshing 24h Access Token using TIKTOK_REFRESH_TOKEN...');
      const params = new URLSearchParams();
      params.set('client_key', clientKey);
      params.set('client_secret', clientSecret);
      params.set('grant_type', 'refresh_token');
      params.set('refresh_token', refreshToken);

      const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = await res.json();
      if (res.ok && data.access_token) {
        console.log('[TikTok] Fresh Access Token obtained automatically!');
        return data.access_token;
      }
      console.warn('[TikTok] Refresh token failed, falling back to TIKTOK_ACCESS_TOKEN:', data.error_description || data.error);
    } catch (err) {
      console.warn('[TikTok] Refresh error:', err instanceof Error ? err.message : err);
    }
  }
  return fallbackToken;
}

async function publishVideoToTikTok(accessToken, videoPath, caption) {
  const buffer = fs.readFileSync(videoPath);
  const videoSize = buffer.length;
  const directPost = process.env.TIKTOK_DIRECT_POST === 'true';

  const initUrl = directPost
    ? 'https://open.tiktokapis.com/v2/post/publish/video/init/'
    : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';

  const initBody = directPost
    ? {
        post_info: {
          title: caption.slice(0, 150),
          privacy_level: 'PUBLIC_TO_EVERYONE',
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: videoSize,
          chunk_size: videoSize,
          total_chunk_count: 1,
        },
      }
    : {
        source_info: {
          source: 'FILE_UPLOAD',
          video_size: videoSize,
          chunk_size: videoSize,
          total_chunk_count: 1,
        },
      };

  const initRes = await fetch(initUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(initBody),
  });
  const initData = await initRes.json();
  if (!initRes.ok || (initData.error && initData.error.code !== 'ok')) {
    throw new Error(`TikTok Init Error: ${JSON.stringify(initData.error || initData)}`);
  }

  const uploadUrl = initData.data?.upload_url;
  const publishId = initData.data?.publish_id;
  if (!uploadUrl) {
    throw new Error('TikTok API không trả về upload_url.');
  }

  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(videoSize),
      'Content-Range': `bytes 0-${videoSize - 1}/${videoSize}`,
    },
    body: buffer,
  });

  if (!putRes.ok) {
    throw new Error(`TikTok Upload Error: HTTP ${putRes.status}`);
  }
  return { publishId, mode: directPost ? 'PUBLIC_DIRECT' : 'DRAFT_INBOX' };
}

async function main() {
  const { dryRun, customTopic } = parseArgs();
  const config = loadConfig();
  const images = listBanhGioImages();

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const { voiceover, caption } = geminiKey
    ? await generateScriptAndCaption(geminiKey, config, customTopic)
    : {
        voiceover:
          'Bánh Giò Nóng tại Bánh Nhà Làm vừa ra lò nghi ngút khói đây cả nhà ơi! Bóc lớp lá chuối xanh thơm lừng, vỏ bột mềm mịn tan nhẹ, nhân đầy ắp thịt băm nấm mèo và hai quả trứng cút béo bùi. Nhắn tin đặt ngay để thưởng thức khi còn nóng nhé!',
        caption: `[DryRun] Bánh Giò Nóng Bánh Nhà Làm — gói lá chuối tươi, nhân thịt băm nấm mèo & 2 trứng cút! #BanhGioNong`,
      };

  const voicePath = await synthesizeVoiceover(voiceover);
  const videoPath = await renderReelVideo(images, voicePath);

  console.log(`\n=== VOICEOVER ===\n${voiceover}\n\n=== VIDEO CAPTION ===\n${caption}\n=====================\n`);

  if (dryRun) {
    console.log(`[DryRun] Render video 9:16 thành công tại ${videoPath} (bỏ qua đăng thật).`);
    return;
  }

  // 1. Facebook Fanpage Video
  const fbPageId = process.env.FB_PAGE_ID?.trim();
  const fbToken = process.env.FB_PAGE_ACCESS_TOKEN?.trim();
  if (fbPageId && fbToken) {
    const fbVideoId = await publishVideoToFacebook(fbPageId, fbToken, videoPath, caption);
    console.log(`[Facebook] Đăng Video thành công! Video ID: ${fbVideoId}`);
  } else {
    console.warn('[Facebook] Bỏ qua vì thiếu FB_PAGE_ID hoặc FB_PAGE_ACCESS_TOKEN.');
  }

  // 2. TikTok Content Posting API (auto-refreshes 24h token when TIKTOK_REFRESH_TOKEN is configured)
  const tiktokToken = await resolveFreshTikTokToken();
  if (tiktokToken) {
    const tkRes = await publishVideoToTikTok(tiktokToken, videoPath, caption);
    console.log(`[TikTok] Đăng Video thành công (${tkRes.mode})! Publish ID: ${tkRes.publishId}`);
  } else {
    console.log('[TikTok] Chưa cấu hình TIKTOK_ACCESS_TOKEN / TIKTOK_REFRESH_TOKEN — đã bỏ qua TikTok.');
  }
}

main().catch((err) => {
  console.error('[Video Autopilot FAILED]', err);
  process.exit(1);
});
