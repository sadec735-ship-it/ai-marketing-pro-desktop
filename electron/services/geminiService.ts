import { net } from 'electron';
import { GoogleGenAI } from '@google/genai';
import { AI_AGENTS } from '../../shared/agents';
import type { GenerateContentInput, GenerateContentResult } from '../../shared/types';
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
    const normalizedPhone = phone.replace(/[\s.-]/g, '');
    const bodyHasPhone = normalizedPhone && parsed.body.replace(/[\s.-]/g, '').includes(normalizedPhone);
    const finalBody =
      phone && !bodyHasPhone
        ? `${parsed.body.trim()}\n\n📞 Hotline / Zalo đặt bánh nhanh: ${phone}`
        : parsed.body;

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
