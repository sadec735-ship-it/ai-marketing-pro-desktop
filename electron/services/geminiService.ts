import { app, net } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';

const execFileAsync = promisify(execFile);
import { AI_AGENTS } from '../../shared/agents';
import type {
  GenerateContentInput,
  GenerateContentResult,
  GenerateGroupVariantResult,
  GenerateVideoInput,
  GenerateVideoResult,
} from '../../shared/types';
import { LocalDatabase } from './database';
import { SecretStore } from './secretStore';

const FORMAT_GUIDES: Record<GenerateContentInput['format'], string> = {
  facebook_post: 'Bài đăng Facebook hoàn chỉnh (Hook 2 dòng đầu hấp dẫn, thân bài mạch lạc có gạch đầu dòng, CTA rõ ràng).',
  video_script: 'Kịch bản video ngắn Facebook Reels 30-45 giây, chia rõ từng mốc giây [0-3s], [3-20s], [20-35s] kèm Visual + Lời thoại + Text trên màn hình.',
  promo_post: 'Bài thông báo khuyến mãi/ưu đãi nổi bật lợi ích, thời gian áp dụng, điều kiện rõ ràng và CTA chốt đơn nhanh.',
  storytelling: 'Bài kể chuyện hậu trường/trải nghiệm khách hàng giàu cảm xúc, tự nhiên, không mang cảm giác quảng cáo cứng.',
  caption_short: '3 phương án caption ngắn gọn (2-4 dòng mỗi phương án) để người dùng chọn nhanh.',
  comment_reply: '4 mẫu phản hồi bình luận/tin nhắn khách hàng lịch sự, tự nhiên và khéo léo dẫn khách đặt hàng.',
};

export class GeminiService {
  constructor(
    private db: LocalDatabase,
    private secretStore: SecretStore
  ) {}

  public async generateContent(input: GenerateContentInput): Promise<GenerateContentResult> {
    const start = Date.now();
    const settings = this.db.getSettings();
    const agent = AI_AGENTS.find((a) => a.id === input.agentId) ?? AI_AGENTS[1];
    const apiKey = this.secretStore.getSecret('gemini_api_key');

    if (!apiKey) {
      return this.generateDemoFallback(agent.name, input, settings.brandName, Date.now() - start);
    }

    const phone = settings.brandPhone.trim();
    const systemInstruction = [
      agent.systemPrompt,
      `Sản phẩm trọng tâm DUY NHẤT: Bánh Giò Nóng thủ công gói lá chuối tươi (vỏ bột gạo mềm mịn nóng hổi, nhân đầy thịt băm tươi xào mộc nhĩ/nấm mèo giòn sần sật và 2 quả trứng cút béo bùi, không hàn the, không chất bảo quản). Mọi nội dung phải xoay quanh Bánh Giò Nóng.`,
      `Thông tin thương hiệu: ${settings.brandName} — ${settings.brandDescription}`,
      phone
        ? `Hotline / Zalo đặt hàng BẮT BUỘC: ${phone}. Luôn ghi rõ chính xác số điện thoại ${phone} trong lời kêu gọi hành động (CTA) ở cuối bài viết.`
        : '',
      `Giọng điệu thương hiệu: ${input.tone?.trim() || settings.brandTone}`,
      `Khách hàng mục tiêu: ${settings.targetAudience}`,
      `Bắt buộc trả về đúng định dạng JSON hợp lệ (không bọc markdown code fence) với 3 trường: {"title": "Tiêu đề ngắn gọn <= 80 ký tự", "body": "Nội dung bài viết/kịch bản đầy đủ tiếng Việt", "hashtags": "#BanhGioNong #BanhNhaLam #Tag3"}`,
    ]
      .filter(Boolean)
      .join('\n');

    const userPrompt = [
      `Nền tảng mục tiêu: ${(input.platform ?? 'facebook').toUpperCase()}`,
      `Định dạng yêu cầu: ${FORMAT_GUIDES[input.format]}`,
      `Chủ đề / Sản phẩm: ${input.topic}`,
      input.extraNotes?.trim() ? `Ghi chú bổ sung: ${input.extraNotes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const fallbackChain = Array.from(
      new Set([settings.geminiModel, 'gemini-3.5-flash-lite', 'gemini-4-neon', 'gemini-4-hydrogen'])
    );

    let rawText = '';
    let usedModel: string = settings.geminiModel;
    let lastError: unknown = null;

    for (const candidateModel of fallbackChain) {
      try {
        rawText = await this.callGeminiModel(apiKey, candidateModel, systemInstruction, userPrompt);
        usedModel = candidateModel;
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = /503|429|high demand|overloaded|unavailable|resource_exhausted|unusable/i.test(msg);
        if (!isTransient) {
          throw err;
        }
        this.db.logActivity(
          `Model ${candidateModel} tạm bận`,
          `Đang tự động chuyển sang model Gemini dự phòng... (${msg.slice(0, 90)})`,
          'ai',
          'warning'
        );
        await new Promise((r) => setTimeout(r, 800));
      }
    }

    if (lastError) {
      throw lastError;
    }

    const parsed = this.parseJsonOutput(rawText, input.topic);
    const websiteUrl = 'https://sadec735-ship-it.github.io/ai-marketing-pro-desktop/';
    const normalizedPhone = phone.replace(/[\s.-]/g, '');
    const bodyHasPhone = normalizedPhone && parsed.body.replace(/[\s.-]/g, '').includes(normalizedPhone);
    const bodyHasWebsite = parsed.body.includes('sadec735-ship-it.github.io');
    const footerParts: string[] = [];
    if (phone && !bodyHasPhone) {
      footerParts.push(`📞 Hotline / Zalo đặt bánh nhanh: ${phone}`);
    }
    if (!bodyHasWebsite) {
      footerParts.push(`🌐 Xem thực đơn & Đặt bánh online: ${websiteUrl}`);
    }
    const finalBody =
      footerParts.length > 0 ? `${parsed.body.trim()}\n\n${footerParts.join('\n')}` : parsed.body;

    this.db.logActivity(
      `AI tạo nội dung (${agent.name})`,
      `Model ${usedModel} · Chủ đề: "${input.topic.slice(0, 50)}"`,
      'ai',
      'success'
    );

    return {
      title: parsed.title,
      body: finalBody,
      hashtags: parsed.hashtags,
      modelUsed: usedModel,
      usedMockFallback: false,
      latencyMs: Date.now() - start,
    };
  }

  public async generateGroupVariant(input: {
    groupId: string;
    groupName: string;
    area?: string;
    notes?: string;
    topic: string;
    style?: string;
  }): Promise<GenerateGroupVariantResult> {
    const angles = [
      'Kể chuyện mới hấp mẻ bánh giò nóng hổi thơm lừng mùi lá chuối tươi',
      'Chia sẻ góc nhìn chân thật như hàng xóm mời nhau ăn sáng / ăn xế',
      'Nhấn mạnh nhân bánh giò đầy ú ụ thịt băm nấm mèo + 2 trứng cút béo bùi',
      'Gợi cảm giác thèm ăn trời mưa / chiều đói bụng, giao nóng tận nơi',
      'Hỏi thăm ngắn gọn tự nhiên kèm ưu đãi đặt chung cho gia đình / văn phòng',
    ];
    const randomAngle = angles[Math.floor(Math.random() * angles.length)];
    const uniqueSeed = Math.floor(1000 + Math.random() * 9000);

    const styleNote =
      input.style === 'video_script'
        ? 'Viết kèm caption ngắn hấp dẫn để đăng kèm Video ngắn / Reels vào nhóm Facebook.'
        : input.style === 'promo'
          ? 'Nhấn mạnh sự tiện lợi, giá hợp lý, freeship/combo khi đặt nhiều bánh.'
          : input.style === 'review'
            ? 'Viết tự nhiên, chân thật như chủ bếp chia sẻ mẻ bánh nhà làm, KHÔNG dùng từ ngữ quảng cáo sáo rỗng.'
            : 'Viết cực kỳ gần gũi, thân thiện như người bán hàng trong chợ cư dân / hội ăn vặt địa phương.';

    const res = await this.generateContent({
      agentId: 'social-writer',
      platform: 'facebook',
      format: input.style === 'video_script' ? 'video_script' : 'facebook_post',
      topic: `${input.topic} (Đăng riêng cho nhóm Facebook: "${input.groupName}"${input.area ? ` - Khu vực: ${input.area}` : ''})`,
      extraNotes: [
        `Mã biến tấu độc nhất #${uniqueSeed}: BẮT BUỘC viết câu mở đầu và cách diễn đạt KHÁC HOÀN TOÀN mọi bài trước đó để tránh trùng lặp nội dung trên Facebook.`,
        `Góc khai thác lần này: ${randomAngle}.`,
        styleNote,
        input.notes ? `Lưu ý riêng của nhóm: ${input.notes}` : '',
        'Độ dài vừa phải (5–9 dòng), dễ đọc trên điện thoại, xuống dòng thoáng.',
      ]
        .filter(Boolean)
        .join(' '),
    });

    return {
      groupId: input.groupId,
      body: res.body,
      hashtags: res.hashtags,
      modelUsed: res.modelUsed,
    };
  }

  private async callGeminiModel(
    apiKey: string,
    model: string,
    systemInstruction: string,
    userPrompt: string
  ): Promise<string> {
    try {
      const client = new GoogleGenAI({ apiKey });
      const interaction = await client.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
      });
      return (interaction.output_text ?? '').trim();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Electron + Node Undici bug when SDK retries a 503 with a consumed Request body ("TypeError: unusable")
      if (!/unusable/i.test(msg)) {
        throw err;
      }
      return this.callGeminiViaNetFetch(apiKey, model, systemInstruction, userPrompt);
    }
  }

  private async callGeminiViaNetFetch(
    apiKey: string,
    model: string,
    systemInstruction: string,
    userPrompt: string
  ): Promise<string> {
    const response = await net.fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        store: false,
      }),
    });

    const data = (await response.json()) as {
      error?: { message?: string; code?: number };
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      outputs?: Array<{ type?: string; text?: string }>;
    };

    if (!response.ok || data.error) {
      throw new Error(`HTTP ${response.status}: ${data.error?.message || 'Gemini API error'}`);
    }

    const texts: string[] = [];
    for (const step of data.steps ?? []) {
      if (step.type === 'model_output') {
        for (const item of step.content ?? []) {
          if (item.type === 'text' && item.text) texts.push(item.text);
        }
      }
    }
    if (texts.length === 0 && data.outputs) {
      for (const out of data.outputs) {
        if (out.type === 'text' && out.text) texts.push(out.text);
      }
    }
    return texts.join('\n').trim();
  }

  public async generateVideo(input: GenerateVideoInput): Promise<GenerateVideoResult> {
    const start = Date.now();
    const apiKey = this.secretStore.getSecret('gemini_api_key');
    if (!apiKey) {
      throw new Error('Vui lòng nhập Google Gemini API Key trong mục Cấu hình để tạo video AI.');
    }

    const aspectRatio = input.aspectRatio ?? '9:16';
    const inputBlocks: Array<Record<string, unknown>> = [];

    if (input.useRealBanhGioRefs !== false) {
      const imgDir = path.join(process.cwd(), 'cloud-autopilot', 'images');
      const img1 = path.join(imgDir, 'banh-gio-1.jpg');
      const img2 = path.join(imgDir, 'banh-gio-2.jpg');
      if (fs.existsSync(img1)) {
        inputBlocks.push({
          type: 'image',
          mime_type: 'image/jpeg',
          data: fs.readFileSync(img1).toString('base64'),
        });
      }
      if (fs.existsSync(img2)) {
        inputBlocks.push({
          type: 'image',
          mime_type: 'image/jpeg',
          data: fs.readFileSync(img2).toString('base64'),
        });
      }
    }

    const videoPrompt =
      inputBlocks.length >= 2
        ? `Use the first image as the starting frame and the second image as the final frame. Create an appetizing, mouth-watering vertical 9:16 short food reel (TikTok / Facebook Reels style) of Vietnamese Bánh Giò Nóng (steaming hot rice dumpling wrapped in fresh green banana leaf). Gentle warm steam rises continuously as the banana leaf opens and the dumpling splits cleanly to reveal rich savory minced pork, crispy wood-ear mushrooms, and two quail eggs inside. Natural warm food photography lighting, smooth cinematic slow-motion close-up, cozy appetizing ambient kitchen sound and gentle upbeat acoustic music. Additional direction: ${input.prompt}`
        : `Create an appetizing vertical 9:16 short food reel (TikTok / Facebook Reels style) of Vietnamese Bánh Giò Nóng (steaming hot glossy white rice dumpling wrapped in fresh green banana leaf with rich minced pork, wood-ear mushroom, and quail egg filling). Natural warm lighting, smooth slow-motion close-up, rising steam, cozy upbeat music. Direction: ${input.prompt}`;

    inputBlocks.push({ type: 'text', text: videoPrompt });

    const response = await net.fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model: 'gemini-omni-1.2-flash',
        input: inputBlocks,
        store: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
        },
      }),
    });

    const data = (await response.json()) as {
      error?: { message?: string };
      steps?: Array<{ type?: string; content?: Array<{ type?: string; data?: string; mime_type?: string }> }>;
      outputs?: Array<{ type?: string; data?: string }>;
    };

    if (!response.ok || data.error) {
      const errMsg = data.error?.message || `HTTP ${response.status}`;
      // Free Tier API key (limit: 0 for video) -> seamlessly render 9:16 Full HD Reel using local FFmpeg!
      if (/free tier|limit:\s*0|rate limit|429|quota|paid/i.test(errMsg)) {
        return this.generateLocalFfmpegReel(start, input.prompt);
      }
      throw new Error(`Lỗi tạo Video Gemini Omni: ${errMsg}`);
    }

    let videoBase64 = '';
    for (const step of data.steps ?? []) {
      if (step.type === 'model_output') {
        for (const item of step.content ?? []) {
          if (item.type === 'video' && item.data) {
            videoBase64 = item.data;
          }
        }
      }
    }
    if (!videoBase64 && data.outputs) {
      for (const out of data.outputs) {
        if (out.type === 'video' && out.data) videoBase64 = out.data;
      }
    }

    if (!videoBase64) {
      throw new Error('Gemini Omni không trả về dữ liệu video (có thể tài khoản API chưa bật Paid tier cho video).');
    }

    const outDir = path.join(app.getPath('videos'), 'AI-Marketing-Pro');
    fs.mkdirSync(outDir, { recursive: true });
    const fileName = `banh-gio-reel-${Date.now()}.mp4`;
    const filePath = path.join(outDir, fileName);
    const buffer = Buffer.from(videoBase64, 'base64');
    fs.writeFileSync(filePath, buffer);

    const sizeMb = (buffer.length / (1024 * 1024)).toFixed(2);
    this.db.logActivity(
      'Tạo video AI 9:16 thành công',
      `File: ${fileName} (${sizeMb} MB) · Model gemini-omni-1.2-flash`,
      'ai',
      'success'
    );

    return {
      filePath,
      fileName,
      modelUsed: 'gemini-omni-1.2-flash',
      latencyMs: Date.now() - start,
      sizeMb,
    };
  }

  private async generateLocalFfmpegReel(startTime: number, promptText = ''): Promise<GenerateVideoResult> {
    const imgDir = path.join(process.cwd(), 'cloud-autopilot', 'images');
    const images = fs
      .readdirSync(imgDir)
      .filter((f) => /^banh-gio-\d+\.(jpg|jpeg|png)$/i.test(f))
      .sort()
      .map((f) => path.join(imgDir, f));

    if (images.length === 0) {
      throw new Error('Không tìm thấy ảnh Bánh Giò Nóng trong thư mục cloud-autopilot/images.');
    }

    const settings = this.db.getSettings();
    const phone = (settings.brandPhone || '0765361431').trim();
    const spacedPhone = phone.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3');
    const voiceText = `Cả nhà ơi, sáng nay hay xế chiều se lạnh mà được cầm trên tay một chiếc Bánh Giò Nóng vừa ra lò tại ${settings.brandName} thì còn gì tuyệt vời bằng! ${
      promptText.trim().length > 25 && promptText.trim().length < 220
        ? promptText.trim()
        : 'Vừa bóc lớp lá chuối xanh tươi là hương thơm nghi ngút khói lan tỏa ngay lập tức. Lớp vỏ bánh làm từ bột gạo chọn lọc đánh tay tỉ mỉ nên cực kỳ mềm mướt, dẻo thơm mà không hề bị cứng.'
    } Xẻ đôi chiếc bánh ra là phần nhân đầy ú ụ, ngập tràn thịt băm tươi xào đậm đà cùng nấm mèo giòn sần sật, đặc biệt mỗi chiếc bánh có sẵn hai quả trứng cút béo bùi ăn hoài không ngán. Nhà em cam kết chuẩn ba không: không chất bảo quản, không hàn the, không phẩm màu, gói mới mỗi ngày. Gọi ngay hoặc nhắn Zalo số ${spacedPhone} để đặt bánh giao nóng tận tay nhé cả nhà ơi!`;

    const outDir = path.join(app.getPath('videos'), 'AI-Marketing-Pro');
    fs.mkdirSync(outDir, { recursive: true });
    const voicePath = path.join(outDir, `voice-${Date.now()}.mp3`);
    let hasVoice = false;
    let audioDur = 36;
    try {
      await execFileAsync(
        'edge-tts',
        ['--voice', 'vi-VN-HoaiMyNeural', '--rate=+5%', '--text', voiceText, '--write-media', voicePath],
        { windowsHide: true, timeout: 60_000 }
      );
      hasVoice = fs.existsSync(voicePath) && fs.statSync(voicePath).size > 1000;
      if (hasVoice) {
        try {
          const { stdout } = await execFileAsync(
            'ffprobe',
            ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', voicePath],
            { windowsHide: true, timeout: 15_000 }
          );
          const d = parseFloat(stdout.trim());
          if (Number.isFinite(d) && d > 5) audioDur = d;
        } catch {
          // keep default
        }
      }
    } catch {
      hasVoice = false;
    }

    const fileName = `banh-gio-reel-9x16-${Date.now()}.mp4`;
    const filePath = path.join(outDir, fileName);

    const fadeDur = 0.5;
    const targetTotal = Math.max(audioDur + 1.0, images.length * 3.0);
    const clipDur = Number(((targetTotal + fadeDur * (images.length - 1)) / images.length).toFixed(2));
    const args: string[] = ['-y'];
    for (const img of images) {
      args.push('-i', img);
    }
    if (hasVoice) {
      args.push('-i', voicePath);
    }

    const filters: string[] = [];
    for (let i = 0; i < images.length; i++) {
      // Scale & center-crop to 1080x1920 (9:16) with smooth Ken Burns zoom-in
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
    if (hasVoice) {
      args.push('-map', `${images.length}:a`, '-c:a', 'aac', '-b:a', '128k', '-shortest');
    }
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      filePath
    );

    await execFileAsync('ffmpeg', args, { windowsHide: true, timeout: 180_000 });
    if (hasVoice) {
      fs.rmSync(voicePath, { force: true });
    }

    const stats = fs.statSync(filePath);
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
    this.db.logActivity(
      'Tạo Video Reels/TikTok 9:16 có giọng đọc (FFmpeg + Hoài My)',
      `Đã ghép ${images.length} ảnh thật Bánh Giò Nóng -> ${fileName} (${sizeMb} MB)`,
      'ai',
      'success'
    );

    return {
      filePath,
      fileName,
      modelUsed: `FFmpeg 9:16 + Giọng đọc Hoài My (${images.length} ảnh · Miễn phí)`,
      latencyMs: Date.now() - startTime,
      sizeMb,
    };
  }

  private parseJsonOutput(raw: string, fallbackTopic: string): { title: string; body: string; hashtags: string } {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    try {
      const parsed = JSON.parse(cleaned) as Partial<{ title: string; body: string; hashtags: string }>;
      if (parsed.body && typeof parsed.body === 'string') {
        return {
          title: (parsed.title || fallbackTopic).slice(0, 120),
          body: parsed.body.trim(),
          hashtags: (parsed.hashtags || '#AIMarketing #Facebook').trim(),
        };
      }
    } catch {
      // Fallback if model returned plain markdown text instead of strict JSON
    }

    const lines = cleaned.split('\n').filter((l) => l.trim());
    const hashLine = lines.find((l) => l.trim().startsWith('#')) ?? '#AIMarketing #Facebook';
    return {
      title: fallbackTopic.slice(0, 90),
      body: cleaned || `Nội dung về ${fallbackTopic}`,
      hashtags: hashLine,
    };
  }

  private generateDemoFallback(
    agentName: string,
    input: GenerateContentInput,
    brandName: string,
    latencyMs: number
  ): GenerateContentResult {
    const cleanTag = brandName.replace(/\s+/g, '');
    const title = `${agentName}: ${input.topic.slice(0, 65)}`;
    const body =
      input.format === 'video_script'
        ? `[BẢN XEM TRƯỚC DEMO — Nhập Gemini API Key tại mục Cấu hình để sinh nội dung AI thật]\n\n🎬 KỊCH BẢN FACEBOOK REELS 30S — ${input.topic.toUpperCase()}\n\n[0-3s | HOOK]\n• Hình ảnh: Cận cảnh sản phẩm của ${brandName} dưới ánh sáng ấm, chuyển động chậm.\n• Text màn hình: "${input.topic} — Bí quyết khiến khách đặt lại mỗi tuần!"\n\n[3-20s | DIỄN BIẾN]\n• Hình ảnh: 3 góc quay nhanh quá trình chuẩn bị chỉn chu, đóng gói sạch đẹp.\n• Lời thoại: "Tại ${brandName}, từng chi tiết đều được làm mới mỗi ngày để mang đến trải nghiệm trọn vẹn nhất."\n\n[20-30s | CTA]\n• Hình ảnh: Thành phẩm hoàn chỉnh kèm ưu đãi.\n• Lời thoại: "Nhắn tin ngay hôm nay để nhận ưu đãi giao nhanh nhé!"`
        : `[BẢN XEM TRƯỚC DEMO — Nhập Gemini API Key tại mục Cấu hình để sinh nội dung AI thật]\n\n✨ ${input.topic.toUpperCase()} — MỚI NHẤT TỪ ${brandName.toUpperCase()}!\n\nBạn đang tìm một lựa chọn vừa chất lượng, vừa chỉn chu cho hôm nay? ${brandName} đã sẵn sàng phục vụ bạn với:\n\n✅ Chất lượng tuyển chọn, làm mới mỗi ngày\n✅ Phong cách phục vụ tận tâm, đóng gói đẹp mắt\n✅ Giao hàng nhanh chóng đúng hẹn\n\n👉 Comment hoặc Inbox ngay cho ${brandName} để được tư vấn và giữ suất ưu đãi hôm nay nhé!`;

    this.db.logActivity(
      `Tạo bản xem trước (${agentName})`,
      'Chưa nhập Gemini API Key — đã tạo kịch bản mẫu để bạn test luồng duyệt & đăng bài.',
      'ai',
      'warning'
    );

    return {
      title,
      body,
      hashtags: `#${cleanTag} #FacebookMarketing #NoiDungTuDong`,
      modelUsed: 'demo-preview (chưa có Gemini API Key)',
      usedMockFallback: true,
      latencyMs: Math.max(latencyMs, 180),
    };
  }
}
