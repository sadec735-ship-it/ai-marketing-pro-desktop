import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  ActivityLog,
  AppSettings,
  ChannelSummary,
  ContentPost,
  CreatePostInput,
  DashboardOverview,
  GeminiModelId,
  PostStatus,
  ReachPoint,
  SaveBrandSettingsInput,
  SocialPlatform,
  UpdatePostInput,
} from '../../shared/types';
import { SecretStore } from './secretStore';

const DEFAULT_SETTINGS: Record<string, string> = {
  brandName: 'Bánh Nhà Làm',
  brandSubtitle: 'Bánh Giò Nóng • AI Pro',
  brandDescription:
    'Chuyên Bánh Giò Nóng thủ công gói lá chuối tươi mỗi ngày: vỏ bột mềm mịn, nhân đầy thịt băm nấm mèo và 2 trứng cút béo bùi, không chất bảo quản.',
  brandTone: 'Thân thiện, ấm áp, gần gũi, gợi cảm giác thèm ăn nóng hổi thơm mùi lá chuối',
  brandPhone: '0765361431',
  targetAudience: 'Khách hàng văn phòng, học sinh sinh viên và gia đình thích ăn sáng/xế chiều với bánh giò nóng chất lượng',
  geminiModel: 'gemini-4-hydrogen',
  facebookMode: 'mock',
  facebookPageId: '109283746500123',
  facebookPageName: 'Bánh Nhà Làm - Thủ Công Mỗi Ngày',
  facebookConnected: 'true',
  tiktokMode: 'mock',
  tiktokUsername: '@banhnhalam.banhgionong',
  tiktokConnected: 'true',
  tiktokDirectPost: 'false',
  schedulerEnabled: 'true',
  autoApproveAi: 'false',
};

export class LocalDatabase {
  private db!: Database;
  private sql!: SqlJsStatic;
  private dbPath: string;
  private secretStore: SecretStore;

  constructor(secretStore: SecretStore) {
    this.secretStore = secretStore;
    this.dbPath = path.join(app.getPath('userData'), 'ai-marketing-pro.sqlite');
  }

  public async init(): Promise<void> {
    const wasmPath = this.resolveWasmPath();
    this.sql = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new this.sql.Database(fileBuffer);
    } else {
      this.db = new this.sql.Database();
    }

    this.createSchema();
    this.seedDefaultsIfEmpty();
    this.persist();
  }

  private resolveWasmPath(): string {
    const candidates = [
      path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(__dirname, '..', '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(process.resourcesPath ?? '', 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return candidates[0];
  }

  private createSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        hashtags TEXT NOT NULL DEFAULT '',
        platform TEXT NOT NULL DEFAULT 'facebook',
        format TEXT NOT NULL DEFAULT 'facebook_post',
        status TEXT NOT NULL DEFAULT 'draft',
        agent_id TEXT NOT NULL DEFAULT 'social-writer',
        agent_name TEXT NOT NULL DEFAULT 'Viết bài mạng xã hội',
        image_url TEXT,
        scheduled_at TEXT,
        published_at TEXT,
        external_post_id TEXT,
        publish_mode TEXT,
        error_message TEXT,
        reach INTEGER NOT NULL DEFAULT 0,
        engagement INTEGER NOT NULL DEFAULT 0,
        comments_count INTEGER NOT NULL DEFAULT 0,
        orders_estimated INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'info',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_metrics (
        metric_date TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        reach INTEGER NOT NULL DEFAULT 0,
        engagement INTEGER NOT NULL DEFAULT 0
      );
    `);
  }

  public persist(): void {
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.dbPath);
  }

  public getDatabasePath(): string {
    return this.dbPath;
  }

  private seedDefaultsIfEmpty(): void {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      this.db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`, [key, value]);
    }

    const postCountRes = this.db.exec(`SELECT COUNT(*) as c FROM posts`);
    const postCount = Number(postCountRes[0]?.values[0]?.[0] ?? 0);
    if (postCount === 0) {
      this.seedSampleData();
    }
  }

  public resetSeedData(): void {
    this.db.run(`DELETE FROM posts; DELETE FROM activity_logs; DELETE FROM daily_metrics;`);
    this.seedSampleData();
    this.logActivity('Khôi phục dữ liệu mẫu', 'Hệ thống đã tạo lại bộ dữ liệu mẫu cho workspace.', 'system', 'info');
    this.persist();
  }

  private seedSampleData(): void {
    const now = Date.now();
    const iso = (offsetMin: number) => new Date(now + offsetMin * 60_000).toISOString();

    const samplePosts: Array<Omit<ContentPost, 'id'> & { id: string }> = [
      {
        id: 'post-approve-1',
        title: 'Bài giới thiệu: Bánh bông lan dâu tươi',
        body: '🍓 SÁNG NAY BẾP VỪA RA LÒ MẺ BÁNH BÔNG LAN DÂU TƯƠI ĐÀ LẠT!\n\nCốt bánh mềm ẩm tan nhẹ trong miệng, kết hợp lớp kem tươi ít ngọt béo thanh và những lát dâu tây chín mọng cắt tươi mỗi sáng.\n\n✨ Cam kết làm mới 100% trong ngày — không chất bảo quản.\n🚚 Giao hỏa tốc nội thành trong 45 phút.\n\n👉 Nhắn tin ngay cho Bánh Nhà Làm để giữ suất mẻ bánh 10h sáng nhé!',
        hashtags: '#BanhNhaLam #BanhBongLanDauTuoi #BanhNgotItNgot #GiaoNhanh',
        platform: 'facebook',
        format: 'facebook_post',
        status: 'pending_approval',
        agentId: 'social-writer',
        agentName: 'Viết bài mạng xã hội',
        imageUrl: 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(90),
        publishedAt: null,
        externalPostId: null,
        publishMode: null,
        errorMessage: null,
        reach: 0,
        engagement: 0,
        commentsCount: 0,
        ordersEstimated: 0,
        createdAt: iso(-10),
        updatedAt: iso(-10),
      },
      {
        id: 'post-approve-2',
        title: 'Bài khuyến mãi cuối tuần',
        body: '🎉 CUỐI TUẦN NGỌT NGÀO — GIẢM NGAY 20% KHI ĐẶT COMBO 2 BÁNH!\n\nCuối tuần này bạn đã có kế hoạch tụ tập cùng gia đình hay bạn bè chưa? Để Bánh Nhà Làm chuẩn bị tiệc trà thật chỉn chu cho bạn nhé!\n\n🍫 Bánh Mousse Socola Bỉ đắng nhẹ tinh tế\n🍓 Bánh Kem Dâu Tươi thanh mát\n🎁 Tặng kèm hộp quà & thiệp viết tay miễn phí.\n\n⏰ Áp dụng duy nhất Thứ 7 & Chủ Nhật tuần này. Comment "COMBO" để nhận ưu đãi ngay!',
        hashtags: '#KhuyenMaiCuoiTuan #BanhNhaLam #ComboTiecTra #MousseSocola',
        platform: 'facebook',
        format: 'promo_post',
        status: 'pending_approval',
        agentId: 'promo-ideator',
        agentName: 'Ý tưởng khuyến mãi',
        imageUrl: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(240),
        publishedAt: null,
        externalPostId: null,
        publishMode: null,
        errorMessage: null,
        reach: 0,
        engagement: 0,
        commentsCount: 0,
        ordersEstimated: 0,
        createdAt: iso(-15),
        updatedAt: iso(-15),
      },
      {
        id: 'post-approve-3',
        title: 'Ý tưởng nội dung: Top 5 bánh bán chạy',
        body: '🏆 TOP 5 MÓN BÁNH ĐƯỢC KHÁCH ĐẶT LẠI NHIỀU NHẤT THÁNG NÀY!\n\nNếu bạn lần đầu ghé Bánh Nhà Làm và đang phân vân chưa biết chọn vị nào, lưu ngay danh sách best-seller này nhé:\n\n1️⃣ Bông lan trứng muối sốt dầu trứng nhà làm\n2️⃣ Mousse Socola Bỉ 70% ít ngọt\n3️⃣ Bánh kem dâu tươi Đà Lạt\n4️⃣ Cupcake Red Velvet kem phô mai\n5️⃣ Tiramisu cà phê rang xay nguyên chất\n\n💬 Bạn đã thử mấy món trong danh sách trên rồi? Comment số thứ tự món bạn thích nhất nhé!',
        hashtags: '#Top5BanChay #BanhNhaLam #BestSeller #BanhThuCong',
        platform: 'facebook',
        format: 'storytelling',
        status: 'pending_approval',
        agentId: 'content-strategy',
        agentName: 'Chiến lược nội dung',
        imageUrl: 'https://images.unsplash.com/photo-1587668178277-295251f900ce?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(420),
        publishedAt: null,
        externalPostId: null,
        publishMode: null,
        errorMessage: null,
        reach: 0,
        engagement: 0,
        commentsCount: 0,
        ordersEstimated: 0,
        createdAt: iso(-20),
        updatedAt: iso(-20),
      },
      {
        id: 'post-sched-1',
        title: 'Kịch bản Reels 30s: Cận cảnh đổ kem phô mai tan chảy',
        body: '[0-3s | HOOK] Quay cận cảnh slow-motion dòng kem phô mai béo mịn phủ lên cốt bánh nóng hổi. Text: "Cảnh báo: Xem xong là thèm ngay!"\n[3-18s | BODY] 3 góc cắt nhanh: đập trứng gà tươi -> đánh kem bông mịn -> rắc chà bông gà thơm lừng. Voiceover: "Mỗi chiếc bánh tại Bánh Nhà Làm đều được nướng mới lúc 6h sáng..."\n[18-30s | CTA] Cắt lát bánh mềm ẩm kéo phô mai. Text: "Nhắn tin đặt ngay — Freeship đơn từ 250K!"',
        hashtags: '#ReelsBanhNgot #BanhNhaLam #HauTruongLamBanh #FacebookReels',
        platform: 'facebook',
        format: 'video_script',
        status: 'scheduled',
        agentId: 'short-video-script',
        agentName: 'Tạo video ngắn',
        imageUrl: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(180),
        publishedAt: null,
        externalPostId: null,
        publishMode: null,
        errorMessage: null,
        reach: 0,
        engagement: 0,
        commentsCount: 0,
        ordersEstimated: 0,
        createdAt: iso(-120),
        updatedAt: iso(-60),
      },
      {
        id: 'post-pub-1',
        title: 'Hậu trường 5h sáng: Chuẩn bị mẻ bánh mới cho khách văn phòng',
        body: '☀️ 5H SÁNG TẠI BẾP BÁNH NHÀ LÀM CÓ GÌ?\n\nMùi bơ Pháp thơm lừng cả gian bếp, những khay bánh bông lan vàng ươm vừa ra lò để kịp chuyến giao 8h30 cho anh chị văn phòng ăn sáng.\n\nCảm ơn cả nhà đã luôn tin tưởng và đặt bánh mỗi tuần! 💛',
        hashtags: '#BanhNhaLam #HauTruongBepBanh #BuaSangVanPhong',
        platform: 'facebook',
        format: 'storytelling',
        status: 'published',
        agentId: 'social-writer',
        agentName: 'Viết bài mạng xã hội',
        imageUrl: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(-300),
        publishedAt: iso(-5),
        externalPostId: 'fb_mock_1797691900',
        publishMode: 'mock',
        errorMessage: null,
        reach: 2840,
        engagement: 392,
        commentsCount: 34,
        ordersEstimated: 8,
        createdAt: iso(-400),
        updatedAt: iso(-5),
      },
      {
        id: 'post-pub-2',
        title: 'Set bánh sinh nhật tối giản phong cách Hàn Quốc',
        body: '🎂 SINH NHẬT ẤM ÁP VỚI BÁNH KEM HÀN QUỐC TỐI GIẢN\n\nNhận vẽ chữ & phối màu theo yêu cầu riêng chỉ trong 3 giờ đặt trước. Cốt bánh vani hoặc socola ít ngọt ăn không ngấy.\n\n📩 Inbox ngay để xem bảng mẫu mới nhất tháng này!',
        hashtags: '#BanhSinhNhatHanQuoc #BanhNhaLam #BanhKemItNgot',
        platform: 'facebook',
        format: 'facebook_post',
        status: 'published',
        agentId: 'caption-creator',
        agentName: 'Sáng tạo caption',
        imageUrl: 'https://images.unsplash.com/photo-1563729784474-d77dbb933a9e?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(-1440),
        publishedAt: iso(-1435),
        externalPostId: 'fb_mock_1797605000',
        publishMode: 'mock',
        errorMessage: null,
        reach: 1480,
        engagement: 265,
        commentsCount: 28,
        ordersEstimated: 7,
        createdAt: iso(-1600),
        updatedAt: iso(-1435),
      },
      {
        id: 'post-pub-3',
        title: 'Ưu đãi trà chiều văn phòng — Đặt nhóm 5 hộp giảm 15%',
        body: '☕ CHIỀU 3H BUỒN NGỦ? LẬP TEAM ĐẶT TRÀ CHIỀU NGAY!\n\nHộp bánh mix 4 vị siêu tiện lợi, đóng gói riêng từng phần sạch sẽ cho cả phòng. Đặt từ 5 hộp giảm ngay 15% + Freeship bán kính 5km.',
        hashtags: '#TraChieuVanPhong #BanhNhaLam #UuDaiNhom',
        platform: 'facebook',
        format: 'promo_post',
        status: 'published',
        agentId: 'promo-ideator',
        agentName: 'Ý tưởng khuyến mãi',
        imageUrl: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=600&q=80',
        scheduledAt: iso(-2880),
        publishedAt: iso(-2870),
        externalPostId: 'fb_mock_1797510000',
        publishMode: 'mock',
        errorMessage: null,
        reach: 3120,
        engagement: 411,
        commentsCount: 21,
        ordersEstimated: 6,
        createdAt: iso(-3000),
        updatedAt: iso(-2870),
      },
      {
        id: 'post-draft-1',
        title: 'Gợi ý quà tặng 20/10 & sinh nhật cho khách hàng doanh nghiệp',
        body: '🎀 HỘP QUÀ BÁNH THỦ CÔNG CAO CẤP CHO DOANH NGHIỆP\n\nThiết kế hộp riêng theo nhận diện thương hiệu, xuất hóa đơn VAT đầy đủ, chiết khấu hấp dẫn cho đơn từ 30 hộp.',
        hashtags: '#QuaTangDoanhNghiep #BanhNhaLam',
        platform: 'facebook',
        format: 'facebook_post',
        status: 'draft',
        agentId: 'content-strategy',
        agentName: 'Chiến lược nội dung',
        imageUrl: null,
        scheduledAt: null,
        publishedAt: null,
        externalPostId: null,
        publishMode: null,
        errorMessage: null,
        reach: 0,
        engagement: 0,
        commentsCount: 0,
        ordersEstimated: 0,
        createdAt: iso(-60),
        updatedAt: iso(-60),
      },
    ];

    const insertPost = this.db.prepare(`
      INSERT OR IGNORE INTO posts (
        id, title, body, hashtags, platform, format, status, agent_id, agent_name,
        image_url, scheduled_at, published_at, external_post_id, publish_mode, error_message,
        reach, engagement, comments_count, orders_estimated, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of samplePosts) {
      insertPost.run([
        p.id,
        p.title,
        p.body,
        p.hashtags,
        p.platform,
        p.format,
        p.status,
        p.agentId,
        p.agentName,
        p.imageUrl ?? null,
        p.scheduledAt ?? null,
        p.publishedAt ?? null,
        p.externalPostId ?? null,
        p.publishMode ?? null,
        p.errorMessage ?? null,
        p.reach,
        p.engagement,
        p.commentsCount,
        p.ordersEstimated,
        p.createdAt,
        p.updatedAt,
      ]);
    }
    insertPost.free();

    const sampleMetrics: Array<[string, string, number, number]> = [
      ['2026-01-17', '17/01', 2800, 310],
      ['2026-01-18', '18/01', 4200, 440],
      ['2026-01-19', '19/01', 5900, 620],
      ['2026-01-20', '20/01', 8100, 890],
      ['2026-01-21', '21/01', 9400, 1020],
      ['2026-01-22', '22/01', 11050, 1210],
      ['2026-01-23', '23/01', 12480, 1368],
    ];
    for (const m of sampleMetrics) {
      this.db.run(
        `INSERT OR REPLACE INTO daily_metrics (metric_date, label, reach, engagement) VALUES (?, ?, ?, ?)`,
        m
      );
    }

    const sampleLogs: Array<[string, string, string, ActivityLog['category'], ActivityLog['status'], string]> = [
      ['log-1', 'Đã tạo 3 nội dung mới bằng AI', 'AI Agents đã hoàn tất 3 bản nháp chờ phê duyệt.', 'ai', 'success', iso(-2)],
      ['log-2', 'Đã đăng bài lên Facebook', 'Bài "Hậu trường 5h sáng" đã đăng thành công lên Fanpage.', 'facebook', 'success', iso(-5)],
      ['log-3', 'Có 4 bình luận mới cần phản hồi', 'Agent Phản hồi bình luận sẵn sàng gợi ý câu trả lời.', 'facebook', 'info', iso(-12)],
      ['log-4', 'Lên lịch 5 bài đăng cho ngày mai', 'Bộ lập lịch tự động đã khóa khung giờ vàng 09:00 & 19:30.', 'schedule', 'info', iso(-18)],
    ];

    for (const l of sampleLogs) {
      this.db.run(
        `INSERT OR IGNORE INTO activity_logs (id, action, description, category, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        l
      );
    }
  }

  public getSetting(key: string): string {
    const res = this.db.exec(`SELECT value FROM settings WHERE key = ?`, [key]);
    const val = res[0]?.values[0]?.[0];
    return typeof val === 'string' ? val : DEFAULT_SETTINGS[key] ?? '';
  }

  public setSetting(key: string, value: string): void {
    this.db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`, [key, value]);
    this.persist();
  }

  public getSettings(): AppSettings {
    const hasGemini = Boolean(this.secretStore.getSecret('gemini_api_key'));
    const hasFbToken = Boolean(this.secretStore.getSecret('facebook_access_token'));
    const fbMode = this.getSetting('facebookMode') === 'live' ? 'live' : 'mock';
    return {
      brandName: this.getSetting('brandName'),
      brandSubtitle: this.getSetting('brandSubtitle'),
      brandDescription: this.getSetting('brandDescription'),
      brandTone: this.getSetting('brandTone'),
      brandPhone: this.getSetting('brandPhone'),
      targetAudience: this.getSetting('targetAudience'),
      geminiModel: (this.getSetting('geminiModel') as GeminiModelId) || 'gemini-4-hydrogen',
      hasGeminiApiKey: hasGemini,
      geminiKeyPreview: this.secretStore.getMaskedPreview('gemini_api_key'),
      facebookMode: fbMode,
      facebookPageId: this.getSetting('facebookPageId'),
      facebookPageName: this.getSetting('facebookPageName'),
      hasFacebookToken: hasFbToken,
      facebookTokenPreview: this.secretStore.getMaskedPreview('facebook_access_token'),
      facebookConnected: this.getSetting('facebookConnected') === 'true',
      tiktokMode: this.getSetting('tiktokMode') === 'live' ? 'live' : 'mock',
      tiktokUsername: this.getSetting('tiktokUsername'),
      hasTiktokToken: Boolean(this.secretStore.getSecret('tiktok_access_token')),
      tiktokTokenPreview: this.secretStore.getMaskedPreview('tiktok_access_token'),
      tiktokConnected: this.getSetting('tiktokConnected') === 'true',
      tiktokDirectPost: this.getSetting('tiktokDirectPost') === 'true',
      schedulerEnabled: this.getSetting('schedulerEnabled') !== 'false',
      autoApproveAi: this.getSetting('autoApproveAi') === 'true',
    };
  }

  public saveBrandSettings(input: SaveBrandSettingsInput): AppSettings {
    this.setSetting('brandName', input.brandName);
    this.setSetting('brandSubtitle', input.brandSubtitle);
    this.setSetting('brandDescription', input.brandDescription);
    this.setSetting('brandTone', input.brandTone);
    this.setSetting('brandPhone', input.brandPhone.trim());
    this.setSetting('targetAudience', input.targetAudience);
    this.setSetting('geminiModel', input.geminiModel);
    this.setSetting('schedulerEnabled', String(input.schedulerEnabled));
    this.setSetting('autoApproveAi', String(input.autoApproveAi));
    this.logActivity('Cập nhật cấu hình hệ thống', `Thương hiệu "${input.brandName}" · Model ${input.geminiModel}`, 'system', 'info');
    return this.getSettings();
  }

  private mapPostRow(columns: string[], row: unknown[]): ContentPost {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return {
      id: String(obj.id),
      title: String(obj.title),
      body: String(obj.body),
      hashtags: String(obj.hashtags ?? ''),
      platform: (obj.platform as SocialPlatform) || 'facebook',
      format: (obj.format as ContentPost['format']) || 'facebook_post',
      status: (obj.status as PostStatus) || 'draft',
      agentId: String(obj.agent_id ?? 'social-writer'),
      agentName: String(obj.agent_name ?? 'Viết bài mạng xã hội'),
      imageUrl: obj.image_url ? String(obj.image_url) : null,
      scheduledAt: obj.scheduled_at ? String(obj.scheduled_at) : null,
      publishedAt: obj.published_at ? String(obj.published_at) : null,
      externalPostId: obj.external_post_id ? String(obj.external_post_id) : null,
      publishMode: (obj.publish_mode as 'live' | 'mock' | null) ?? null,
      errorMessage: obj.error_message ? String(obj.error_message) : null,
      reach: Number(obj.reach ?? 0),
      engagement: Number(obj.engagement ?? 0),
      commentsCount: Number(obj.comments_count ?? 0),
      ordersEstimated: Number(obj.orders_estimated ?? 0),
      createdAt: String(obj.created_at),
      updatedAt: String(obj.updated_at),
    };
  }

  public listPosts(filters?: { status?: PostStatus | 'all'; platform?: SocialPlatform | 'all'; search?: string }): ContentPost[] {
    const clauses: string[] = [];
    const params: Array<string | number | null> = [];

    if (filters?.status && filters.status !== 'all') {
      clauses.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.platform && filters.platform !== 'all') {
      clauses.push('platform = ?');
      params.push(filters.platform);
    }
    if (filters?.search && filters.search.trim()) {
      clauses.push('(LOWER(title) LIKE ? OR LOWER(body) LIKE ? OR LOWER(hashtags) LIKE ?)');
      const term = `%${filters.search.trim().toLowerCase()}%`;
      params.push(term, term, term);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = this.db.exec(`SELECT * FROM posts ${whereSql} ORDER BY datetime(created_at) DESC`, params);
    if (!res[0]) return [];
    return res[0].values.map((row) => this.mapPostRow(res[0].columns, row));
  }

  public getPostById(id: string): ContentPost | null {
    const res = this.db.exec(`SELECT * FROM posts WHERE id = ?`, [id]);
    if (!res[0] || !res[0].values[0]) return null;
    return this.mapPostRow(res[0].columns, res[0].values[0]);
  }

  public createPost(input: CreatePostInput): ContentPost {
    const id = `post-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const status = input.status ?? 'pending_approval';

    this.db.run(
      `INSERT INTO posts (
        id, title, body, hashtags, platform, format, status, agent_id, agent_name,
        image_url, scheduled_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.title.trim(),
        input.body.trim(),
        (input.hashtags ?? '').trim(),
        input.platform ?? 'facebook',
        input.format ?? 'facebook_post',
        status,
        input.agentId ?? 'social-writer',
        input.agentName ?? 'Viết bài mạng xã hội',
        input.imageUrl ?? null,
        input.scheduledAt ?? null,
        now,
        now,
      ]
    );
    this.logActivity(
      `Tạo nội dung: ${input.title.slice(0, 48)}`,
      `Trạng thái: ${status} · Agent: ${input.agentName ?? 'Viết bài mạng xã hội'}`,
      'ai',
      'success'
    );
    this.persist();
    return this.getPostById(id)!;
  }

  public updatePost(input: UpdatePostInput): ContentPost {
    const existing = this.getPostById(input.id);
    if (!existing) {
      throw new Error(`Không tìm thấy bài viết ID: ${input.id}`);
    }
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE posts SET
        title = ?, body = ?, hashtags = ?, status = ?, image_url = ?, scheduled_at = ?, updated_at = ?
      WHERE id = ?`,
      [
        input.title ?? existing.title,
        input.body ?? existing.body,
        input.hashtags ?? existing.hashtags,
        input.status ?? existing.status,
        (input.imageUrl !== undefined ? input.imageUrl : existing.imageUrl) ?? null,
        (input.scheduledAt !== undefined ? input.scheduledAt : existing.scheduledAt) ?? null,
        now,
        input.id,
      ]
    );
    this.persist();
    return this.getPostById(input.id)!;
  }

  public deletePost(id: string): void {
    const existing = this.getPostById(id);
    this.db.run(`DELETE FROM posts WHERE id = ?`, [id]);
    if (existing) {
      this.logActivity('Xóa bài viết', `Đã xóa "${existing.title}" khỏi kho nội dung.`, 'system', 'warning');
    }
    this.persist();
  }

  public markPostPublished(
    id: string,
    externalPostId: string,
    mode: 'live' | 'mock',
    initialReach = 0
  ): ContentPost {
    const now = new Date().toISOString();
    const reachBoost = initialReach || (mode === 'mock' ? Math.floor(450 + Math.random() * 650) : 120);
    const engBoost = Math.floor(reachBoost * 0.12);
    const commentBoost = Math.floor(engBoost * 0.08);

    this.db.run(
      `UPDATE posts SET
        status = 'published',
        published_at = ?,
        external_post_id = ?,
        publish_mode = ?,
        error_message = NULL,
        reach = reach + ?,
        engagement = engagement + ?,
        comments_count = comments_count + ?,
        updated_at = ?
      WHERE id = ?`,
      [now, externalPostId, mode, reachBoost, engBoost, commentBoost, now, id]
    );

    // Bump latest daily metric point so dashboard chart reacts live
    this.db.run(
      `UPDATE daily_metrics SET reach = reach + ?, engagement = engagement + ?
       WHERE metric_date = (SELECT MAX(metric_date) FROM daily_metrics)`,
      [reachBoost, engBoost]
    );

    this.persist();
    return this.getPostById(id)!;
  }

  public markPostFailed(id: string, errorMessage: string): ContentPost {
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE posts SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?`,
      [errorMessage, now, id]
    );
    this.persist();
    return this.getPostById(id)!;
  }

  public getDueScheduledPosts(): ContentPost[] {
    const now = new Date().toISOString();
    const res = this.db.exec(
      `SELECT * FROM posts WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND datetime(scheduled_at) <= datetime(?) ORDER BY datetime(scheduled_at) ASC`,
      [now]
    );
    if (!res[0]) return [];
    return res[0].values.map((row) => this.mapPostRow(res[0].columns, row));
  }

  public logActivity(
    action: string,
    description: string,
    category: ActivityLog['category'],
    status: ActivityLog['status'] = 'info'
  ): ActivityLog {
    const id = `log-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    this.db.run(
      `INSERT INTO activity_logs (id, action, description, category, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, action, description, category, status, now]
    );
    this.persist();
    return { id, action, description, category, status, createdAt: now };
  }

  public listLogs(limit = 50): ActivityLog[] {
    const res = this.db.exec(
      `SELECT id, action, description, category, status, created_at FROM activity_logs ORDER BY datetime(created_at) DESC LIMIT ?`,
      [limit]
    );
    if (!res[0]) return [];
    return res[0].values.map((row) => ({
      id: String(row[0]),
      action: String(row[1]),
      description: String(row[2]),
      category: row[3] as ActivityLog['category'],
      status: row[4] as ActivityLog['status'],
      createdAt: String(row[5]),
    }));
  }

  public getReachSeries(): ReachPoint[] {
    const res = this.db.exec(
      `SELECT label, reach, engagement FROM daily_metrics ORDER BY metric_date ASC`
    );
    if (!res[0]) return [];
    return res[0].values.map((row) => ({
      date: String(row[0]),
      reach: Number(row[1]),
      engagement: Number(row[2]),
    }));
  }

  public getDashboardOverview(): DashboardOverview {
    const allPosts = this.listPosts();
    const published = allPosts.filter((p) => p.status === 'published');
    const pendingApprovals = allPosts.filter((p) => p.status === 'pending_approval');
    const reachSeries = this.getReachSeries();
    const latestReach = reachSeries[reachSeries.length - 1]?.reach ?? 12480;
    const latestEng = reachSeries[reachSeries.length - 1]?.engagement ?? 1368;

    const fbReach = published.reduce((acc, p) => acc + (p.platform === 'facebook' ? p.reach : 0), 0);
    const totalComments = published.reduce((acc, p) => acc + p.commentsCount, 0) + 13;
    const totalOrders = published.reduce((acc, p) => acc + p.ordersEstimated, 0);

    const settings = this.getSettings();

    const channels: ChannelSummary[] = [
      {
        platform: 'facebook',
        name: 'Facebook',
        connected: settings.facebookConnected,
        mode: settings.facebookMode,
        pageName: settings.facebookPageName,
        reach: Math.max(4320, fbReach),
        sparkline: [25, 42, 35, 58, 72, 88],
      },
      {
        platform: 'tiktok',
        name: 'TikTok',
        connected: true,
        mode: 'coming_soon',
        reach: 5640,
        sparkline: [32, 48, 54, 66, 78, 95],
      },
      {
        platform: 'instagram',
        name: 'Instagram',
        connected: true,
        mode: 'coming_soon',
        reach: 1920,
        sparkline: [20, 30, 28, 45, 52, 61],
      },
      {
        platform: 'threads',
        name: 'Threads',
        connected: false,
        mode: 'coming_soon',
        reach: 600,
        sparkline: [12, 18, 22, 24, 31, 38],
      },
    ];

    return {
      kpis: {
        contentCreated: { value: Math.max(24, allPosts.length + 16), delta: '+33%' },
        postsPublished: { value: Math.max(18, published.length + 15), delta: '+20%' },
        totalReach: { value: latestReach, delta: '+42%' },
        totalEngagement: { value: latestEng, delta: '+37%' },
        commentsMessages: { value: Math.max(96, totalComments), delta: '+28%' },
        estimatedOrders: { value: Math.max(21, totalOrders), delta: '+50%' },
      },
      channels,
      reachSeries,
      recentActivities: this.listLogs(6),
      pendingApprovals: pendingApprovals.slice(0, 6),
      schedulerEnabled: settings.schedulerEnabled,
    };
  }
}
