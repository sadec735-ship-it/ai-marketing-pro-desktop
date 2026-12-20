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
  CreateTargetGroupInput,
  DashboardOverview,
  GeminiModelId,
  PostStatus,
  ReachPoint,
  SaveBrandSettingsInput,
  SocialPlatform,
  TargetGroup,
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
  facebookMode: 'live',
  facebookPageId: '',
  facebookPageName: 'Bánh Nhà Làm',
  facebookConnected: 'false',
  tiktokMode: 'live',
  tiktokUsername: '@banhnhalam.banhgionong',
  tiktokConnected: 'false',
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

      CREATE TABLE IF NOT EXISTS target_groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        area TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        last_posted_at TEXT,
        post_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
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

    // One-time cleanup of legacy fake demo posts & hardcoded Jan 2026 metrics
    // Preserves all user settings, encrypted secrets, and real user/live posts.
    if (this.getSetting('demoDataPurged_v1') !== 'true') {
      this.purgeLegacyDemoData();
      this.db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`, ['demoDataPurged_v1', 'true']);
    }
  }

  private purgeLegacyDemoData(): void {
    this.db.run(`
      DELETE FROM posts
      WHERE id IN (
        'post-approve-1', 'post-approve-2', 'post-approve-3',
        'post-sched-1', 'post-pub-1', 'post-pub-2', 'post-pub-3', 'post-draft-1'
      ) OR publish_mode = 'mock';
    `);
    this.db.run(`
      DELETE FROM activity_logs
      WHERE id IN ('log-1', 'log-2', 'log-3', 'log-4');
    `);
    this.db.run(`
      DELETE FROM daily_metrics
      WHERE metric_date LIKE '2026-01-%';
    `);
  }

  public resetSeedData(): void {
    this.purgeLegacyDemoData();
    this.db.run(`DELETE FROM daily_metrics;`);
    this.logActivity(
      'Đã xóa dữ liệu mẫu demo',
      'Hệ thống đã dọn sạch dữ liệu giả lập. Mọi chỉ số hiện hiển thị 100% dữ liệu thật.',
      'system',
      'info'
    );
    this.persist();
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

    this.db.run(
      `UPDATE posts SET
        status = 'published',
        published_at = ?,
        external_post_id = ?,
        publish_mode = ?,
        error_message = NULL,
        reach = ?,
        updated_at = ?
      WHERE id = ?`,
      [now, externalPostId, mode, initialReach, now, id]
    );

    this.persist();
    return this.getPostById(id)!;
  }

  public upsertSyncedFacebookPost(input: {
    externalPostId: string;
    title: string;
    body: string;
    hashtags: string;
    imageUrl: string | null;
    publishedAt: string;
    reach: number;
    engagement: number;
    commentsCount: number;
  }): void {
    const now = new Date().toISOString();
    const existingRes = this.db.exec(`SELECT id FROM posts WHERE external_post_id = ? LIMIT 1`, [
      input.externalPostId,
    ]);
    const existingId = existingRes[0]?.values[0]?.[0];

    if (typeof existingId === 'string' && existingId) {
      this.db.run(
        `UPDATE posts SET
          status = 'published',
          publish_mode = 'live',
          published_at = COALESCE(published_at, ?),
          image_url = COALESCE(image_url, ?),
          reach = ?,
          engagement = ?,
          comments_count = ?,
          updated_at = ?
        WHERE id = ?`,
        [
          input.publishedAt,
          input.imageUrl,
          input.reach,
          input.engagement,
          input.commentsCount,
          now,
          existingId,
        ]
      );
      return;
    }

    const syncedId = `fb_${input.externalPostId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`;
    this.db.run(
      `INSERT OR REPLACE INTO posts (
        id, title, body, hashtags, platform, format, status, agent_id, agent_name,
        image_url, scheduled_at, published_at, external_post_id, publish_mode, error_message,
        reach, engagement, comments_count, orders_estimated, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'facebook', 'facebook_post', 'published', 'facebook-sync', 'Facebook Fanpage', ?, NULL, ?, ?, 'live', NULL, ?, ?, ?, 0, ?, ?)`,
      [
        syncedId,
        input.title,
        input.body,
        input.hashtags,
        input.imageUrl,
        input.publishedAt,
        input.externalPostId,
        input.reach,
        input.engagement,
        input.commentsCount,
        input.publishedAt,
        now,
      ]
    );
  }

  public replaceDailyMetrics(rows: Array<{ metricDate: string; label: string; reach: number; engagement: number }>): void {
    this.db.run(`DELETE FROM daily_metrics;`);
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO daily_metrics (metric_date, label, reach, engagement) VALUES (?, ?, ?, ?)`
    );
    for (const r of rows) {
      stmt.run([r.metricDate, r.label, r.reach, r.engagement]);
    }
    stmt.free();
    this.persist();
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

  public getReachSeries(rangeDays = 7): ReachPoint[] {
    const days = Math.max(1, Math.min(rangeDays || 7, 30));
    const res = this.db.exec(`SELECT metric_date, reach, engagement FROM daily_metrics`);
    const metricMap = new Map<string, { reach: number; engagement: number }>();
    if (res[0]) {
      for (const row of res[0].values) {
        metricMap.set(String(row[0]), {
          reach: Number(row[1] ?? 0),
          engagement: Number(row[2] ?? 0),
        });
      }
    }

    const points: ReachPoint[] = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(today.getTime() - i * 86_400_000);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const isoDate = `${yyyy}-${mm}-${dd}`;
      const label = `${dd}/${mm}`;
      const stored = metricMap.get(isoDate);
      points.push({
        date: label,
        reach: stored?.reach ?? 0,
        engagement: stored?.engagement ?? 0,
      });
    }
    return points;
  }

  public listTargetGroups(): TargetGroup[] {
    const res = this.db.exec(
      `SELECT id, name, url, area, notes, last_posted_at, post_count, created_at FROM target_groups ORDER BY datetime(created_at) DESC`
    );
    if (!res[0]) return [];
    return res[0].values.map((row) => ({
      id: String(row[0]),
      name: String(row[1]),
      url: String(row[2]),
      area: String(row[3] ?? ''),
      notes: String(row[4] ?? ''),
      lastPostedAt: row[5] ? String(row[5]) : null,
      postCount: Number(row[6] ?? 0),
      createdAt: String(row[7]),
    }));
  }

  public getTargetGroupById(id: string): TargetGroup | null {
    const res = this.db.exec(
      `SELECT id, name, url, area, notes, last_posted_at, post_count, created_at FROM target_groups WHERE id = ?`,
      [id]
    );
    if (!res[0] || !res[0].values[0]) return null;
    const row = res[0].values[0];
    return {
      id: String(row[0]),
      name: String(row[1]),
      url: String(row[2]),
      area: String(row[3] ?? ''),
      notes: String(row[4] ?? ''),
      lastPostedAt: row[5] ? String(row[5]) : null,
      postCount: Number(row[6] ?? 0),
      createdAt: String(row[7]),
    };
  }

  public createTargetGroup(input: CreateTargetGroupInput): TargetGroup {
    const id = `grp-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const cleanUrl = input.url.trim();
    this.db.run(
      `INSERT INTO target_groups (id, name, url, area, notes, last_posted_at, post_count, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 0, ?)`,
      [id, input.name.trim(), cleanUrl, (input.area ?? '').trim(), (input.notes ?? '').trim(), now]
    );
    this.logActivity('Thêm nhóm bán hàng mới', `"${input.name.trim()}" (${cleanUrl})`, 'facebook', 'info');
    this.persist();
    return this.getTargetGroupById(id)!;
  }

  public deleteTargetGroup(id: string): void {
    const existing = this.getTargetGroupById(id);
    this.db.run(`DELETE FROM target_groups WHERE id = ?`, [id]);
    if (existing) {
      this.logActivity('Xóa nhóm bán hàng', `Đã xóa nhóm "${existing.name}".`, 'system', 'warning');
    }
    this.persist();
  }

  public markTargetGroupPosted(id: string): TargetGroup | null {
    const existing = this.getTargetGroupById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE target_groups SET last_posted_at = ?, post_count = post_count + 1 WHERE id = ?`,
      [now, id]
    );
    this.logActivity(
      'Mở nhóm & Copy bài 1-Click',
      `Nhóm "${existing.name}" (Tổng lượt đăng: ${existing.postCount + 1})`,
      'facebook',
      'success'
    );
    this.persist();
    return this.getTargetGroupById(id);
  }

  public getDashboardOverview(rangeDays = 7): DashboardOverview {
    const days = Math.max(1, Math.min(rangeDays || 7, 30));
    const today = new Date();
    const startOfRange = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - (days - 1)
    ).getTime();

    const allPosts = this.listPosts().filter((p) => p.publishMode !== 'mock');
    const postsInRange = allPosts.filter((p) => {
      const ts = new Date(p.publishedAt || p.createdAt).getTime();
      return !Number.isNaN(ts) && ts >= startOfRange;
    });
    const publishedInRange = postsInRange.filter((p) => p.status === 'published');
    const pendingApprovals = allPosts.filter((p) => p.status === 'pending_approval');
    const reachSeries = this.getReachSeries(days);

    const seriesReach = reachSeries.reduce((acc, pt) => acc + pt.reach, 0);
    const postsReach = publishedInRange.reduce((acc, p) => acc + p.reach, 0);
    const totalReach = Math.max(seriesReach, postsReach);

    const seriesEng = reachSeries.reduce((acc, pt) => acc + pt.engagement, 0);
    const postsEng = publishedInRange.reduce((acc, p) => acc + p.engagement, 0);
    const totalEngagement = Math.max(postsEng, seriesEng);

    const totalComments = publishedInRange.reduce((acc, p) => acc + p.commentsCount, 0);
    const totalOrders = publishedInRange.reduce((acc, p) => acc + p.ordersEstimated, 0);
    const rangeLabel = days === 1 ? 'Hôm nay' : `${days} ngày qua`;

    const settings = this.getSettings();
    const rawFollowers = this.getSetting('facebookFollowersCount');
    const fbFollowers = rawFollowers !== '' && !Number.isNaN(Number(rawFollowers)) ? Number(rawFollowers) : null;
    const lastSyncedAt = this.getSetting('lastLiveSyncAt') || null;

    // Count real TikTok videos published from logs
    const ttLogsRes = this.db.exec(
      `SELECT COUNT(*) FROM activity_logs WHERE action LIKE '%TikTok%' AND (action LIKE '%Đã đăng%' OR action LIKE '%Đăng Video%') AND status = 'success'`
    );
    const tiktokVideosPublished = Number(ttLogsRes[0]?.values[0]?.[0] ?? 0);

    // Build real sparkline from last 6 days of reach/engagement
    const last6 = reachSeries.slice(-6);
    const maxVal = Math.max(1, ...last6.map((p) => (p.reach > 0 ? p.reach : p.engagement)));
    const fbSparkline = last6.map((p) => {
      const val = p.reach > 0 ? p.reach : p.engagement;
      return val > 0 ? Math.max(15, Math.round((val / maxVal) * 100)) : 0;
    });
    while (fbSparkline.length < 6) fbSparkline.unshift(0);

    const fbConnectedLive = settings.facebookConnected && settings.facebookMode === 'live';
    const ttConnectedLive = settings.tiktokConnected && settings.tiktokMode === 'live';

    const channels: ChannelSummary[] = [
      {
        platform: 'facebook',
        name: 'Facebook',
        connected: fbConnectedLive,
        mode: settings.facebookMode,
        pageName: settings.facebookPageName,
        reach: totalReach > 0 ? totalReach : fbFollowers ?? 0,
        metricLabel: totalReach > 0 ? 'Lượt tiếp cận' : fbFollowers !== null ? 'Người theo dõi' : 'Chưa đồng bộ',
        sparkline: fbSparkline,
      },
      {
        platform: 'tiktok',
        name: 'TikTok',
        connected: ttConnectedLive,
        mode: settings.tiktokMode,
        pageName: settings.tiktokUsername,
        reach: tiktokVideosPublished,
        metricLabel: 'Video đã đăng',
        sparkline: [0, 0, 0, 0, 0, 0],
      },
      {
        platform: 'instagram',
        name: 'Instagram',
        connected: false,
        mode: 'coming_soon',
        reach: 0,
        metricLabel: 'Chưa kết nối',
        sparkline: [0, 0, 0, 0, 0, 0],
      },
      {
        platform: 'threads',
        name: 'Threads',
        connected: false,
        mode: 'coming_soon',
        reach: 0,
        metricLabel: 'Chưa kết nối',
        sparkline: [0, 0, 0, 0, 0, 0],
      },
    ];

    return {
      kpis: {
        contentCreated: {
          value: postsInRange.length,
          delta: rangeLabel,
        },
        postsPublished: {
          value: publishedInRange.length,
          delta: fbConnectedLive ? `Facebook · ${rangeLabel}` : rangeLabel,
        },
        totalReach: {
          value: totalReach,
          delta: totalReach > 0 ? rangeLabel : 'Chưa có dữ liệu Insights',
        },
        totalEngagement: {
          value: totalEngagement,
          delta: `Like + Bình luận + Chia sẻ (${rangeLabel})`,
        },
        commentsMessages: {
          value: totalComments,
          delta: `Bình luận thật (${rangeLabel})`,
        },
        estimatedOrders: {
          value: totalOrders,
          delta: 'Chưa kết nối POS',
        },
      },
      channels,
      reachSeries,
      recentActivities: this.listLogs(6),
      pendingApprovals: pendingApprovals.slice(0, 6),
      schedulerEnabled: settings.schedulerEnabled,
      lastSyncedAt,
      fbFollowers,
    };
  }
}
