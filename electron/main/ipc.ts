import { BrowserWindow, clipboard, dialog, ipcMain, nativeImage, shell } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';

const execFileAsync = promisify(execFile);
const WEBSITE_LIVE_URL = 'https://banhgionhalam.com';
import { AI_AGENTS } from '../../shared/agents';
import { LocalDatabase } from '../services/database';
import { SecretStore } from '../services/secretStore';
import { GeminiService } from '../services/geminiService';
import { FacebookService } from '../services/facebookService';
import { TikTokService } from '../services/tiktokService';
import { AdsService } from '../services/adsService';

const GenerateSchema = z.object({
  agentId: z.string().min(1),
  topic: z.string().min(2, 'Vui lòng nhập chủ đề tối thiểu 2 ký tự'),
  format: z.enum(['facebook_post', 'video_script', 'promo_post', 'storytelling', 'caption_short', 'comment_reply']),
  tone: z.string().optional(),
  extraNotes: z.string().optional(),
  platform: z.enum(['facebook', 'tiktok', 'instagram', 'threads']).optional(),
});

const CreatePostSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  hashtags: z.string().optional(),
  platform: z.enum(['facebook', 'tiktok', 'instagram', 'threads']).optional(),
  format: z.enum(['facebook_post', 'video_script', 'promo_post', 'storytelling', 'caption_short', 'comment_reply']).optional(),
  status: z.enum(['draft', 'pending_approval', 'approved', 'scheduled', 'published', 'rejected', 'failed']).optional(),
  agentId: z.string().optional(),
  agentName: z.string().optional(),
  imageUrl: z.string().nullable().optional(),
  scheduledAt: z.string().nullable().optional(),
});

const UpdatePostSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  body: z.string().min(1).optional(),
  hashtags: z.string().optional(),
  status: z.enum(['draft', 'pending_approval', 'approved', 'scheduled', 'published', 'rejected', 'failed']).optional(),
  imageUrl: z.string().nullable().optional(),
  scheduledAt: z.string().nullable().optional(),
});

const FacebookConfigSchema = z.object({
  facebookMode: z.enum(['mock', 'live']),
  facebookPageId: z.string(),
  facebookPageName: z.string(),
  facebookAccessToken: z.string().optional(),
});

const TikTokConfigSchema = z.object({
  tiktokMode: z.enum(['mock', 'live']),
  tiktokUsername: z.string(),
  tiktokDirectPost: z.boolean(),
  tiktokAccessToken: z.string().optional(),
});

const BrandSettingsSchema = z.object({
  brandName: z.string().min(1),
  brandSubtitle: z.string().min(1),
  brandDescription: z.string(),
  brandTone: z.string(),
  brandPhone: z.string().optional().default(''),
  targetAudience: z.string(),
  geminiModel: z.enum(['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-3.5-flash-lite']),
  schedulerEnabled: z.boolean(),
  autoApproveAi: z.boolean(),
});

export function registerIpcHandlers(deps: {
  getMainWindow: () => BrowserWindow | null;
  db: LocalDatabase;
  secretStore: SecretStore;
  gemini: GeminiService;
  facebook: FacebookService;
  tiktok: TikTokService;
  ads: AdsService;
}): void {
  const { getMainWindow, db, secretStore, gemini, facebook, tiktok, ads } = deps;

  // Window controls
  ipcMain.handle('window:minimize', () => {
    getMainWindow()?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    const win = getMainWindow();
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle('window:close', () => {
    getMainWindow()?.close();
  });

  // Dashboard
  ipcMain.handle('dashboard:getOverview', (_event, rangeDays?: unknown) => {
    const days = typeof rangeDays === 'number' && rangeDays > 0 ? rangeDays : 7;
    return db.getDashboardOverview(days);
  });

  ipcMain.handle('dashboard:syncLive', async () => {
    return facebook.syncLiveInsights();
  });

  // AI Agents
  ipcMain.handle('agents:list', () => AI_AGENTS);
  ipcMain.handle('agents:run', async (_event, rawInput: unknown) => {
    const input = GenerateSchema.parse(rawInput);
    return gemini.generateContent(input);
  });
  ipcMain.handle('agents:generateVideo', async (_event, rawInput: unknown) => {
    const input = z
      .object({
        prompt: z.string().min(2),
        useRealBanhGioRefs: z.boolean().optional(),
        aspectRatio: z.enum(['9:16', '16:9']).optional(),
      })
      .parse(rawInput);
    return gemini.generateVideo(input);
  });

  // Posts CRUD & Lifecycle
  ipcMain.handle('posts:list', (_event, filters?: { status?: string; platform?: string; search?: string }) => {
    return db.listPosts(filters as Parameters<LocalDatabase['listPosts']>[0]);
  });

  ipcMain.handle('posts:create', (_event, rawInput: unknown) => {
    const input = CreatePostSchema.parse(rawInput);
    return db.createPost(input);
  });

  ipcMain.handle('posts:update', (_event, rawInput: unknown) => {
    const input = UpdatePostSchema.parse(rawInput);
    return db.updatePost(input);
  });

  ipcMain.handle('posts:delete', (_event, id: unknown) => {
    const postId = z.string().min(1).parse(id);
    db.deletePost(postId);
    return { ok: true };
  });

  ipcMain.handle('posts:approve', (_event, id: unknown) => {
    const postId = z.string().min(1).parse(id);
    const existing = db.getPostById(postId);
    if (!existing) throw new Error('Không tìm thấy bài viết');
    const nextStatus = existing.scheduledAt ? 'scheduled' : 'approved';
    const updated = db.updatePost({ id: postId, status: nextStatus });
    db.logActivity(
      `Đã duyệt nội dung`,
      `"${existing.title}" -> ${nextStatus === 'scheduled' ? 'Đã lên lịch tự động đăng' : 'Sẵn sàng đăng'}`,
      'approval',
      'success'
    );
    return updated;
  });

  ipcMain.handle('posts:reject', (_event, id: unknown) => {
    const postId = z.string().min(1).parse(id);
    const existing = db.getPostById(postId);
    if (!existing) throw new Error('Không tìm thấy bài viết');
    const updated = db.updatePost({ id: postId, status: 'rejected' });
    db.logActivity(`Từ chối nội dung`, `"${existing.title}" đã được chuyển sang Từ chối.`, 'approval', 'warning');
    return updated;
  });

  ipcMain.handle('posts:schedule', (_event, id: unknown, scheduledAt: unknown) => {
    const postId = z.string().min(1).parse(id);
    const isoDate = z.string().min(4).parse(scheduledAt);
    const existing = db.getPostById(postId);
    if (!existing) throw new Error('Không tìm thấy bài viết');
    const updated = db.updatePost({ id: postId, status: 'scheduled', scheduledAt: isoDate });
    db.logActivity(
      `Lên lịch đăng bài Facebook`,
      `"${existing.title}" hẹn đăng lúc ${new Date(isoDate).toLocaleString('vi-VN')}`,
      'schedule',
      'info'
    );
    return updated;
  });

  ipcMain.handle('posts:publishNow', async (_event, id: unknown) => {
    const postId = z.string().min(1).parse(id);
    return facebook.publishPost(postId);
  });

  // Facebook Config & Test
  ipcMain.handle('facebook:saveConfig', (_event, rawInput: unknown) => {
    const input = FacebookConfigSchema.parse(rawInput);
    db.setSetting('facebookMode', input.facebookMode);
    db.setSetting('facebookPageId', input.facebookPageId.trim());
    db.setSetting('facebookPageName', input.facebookPageName.trim() || 'Fanpage Facebook');
    if (input.facebookAccessToken && input.facebookAccessToken.trim()) {
      secretStore.setSecret('facebook_access_token', input.facebookAccessToken.trim());
    }
    if (input.facebookMode === 'mock') {
      db.setSetting('facebookConnected', 'true');
    }
    db.logActivity(
      'Lưu cấu hình Facebook',
      `Chế độ: ${input.facebookMode.toUpperCase()} · Page: ${input.facebookPageName || input.facebookPageId}`,
      'facebook',
      'info'
    );
    return db.getSettings();
  });

  ipcMain.handle('facebook:testConnection', async () => {
    return facebook.testConnection();
  });

  ipcMain.handle('facebook:publishVideo', async (_event, filePath: unknown, caption: unknown) => {
    const fp = z.string().min(1).parse(filePath);
    const cap = z.string().parse(caption);
    return facebook.publishVideo(fp, cap);
  });

  // TikTok Config, Test & Publish Video
  ipcMain.handle('tiktok:saveConfig', (_event, rawInput: unknown) => {
    const input = TikTokConfigSchema.parse(rawInput);
    db.setSetting('tiktokMode', input.tiktokMode);
    db.setSetting('tiktokUsername', input.tiktokUsername.trim() || '@banhnhalam.banhgionong');
    db.setSetting('tiktokDirectPost', String(input.tiktokDirectPost));
    if (input.tiktokAccessToken && input.tiktokAccessToken.trim()) {
      secretStore.setSecret('tiktok_access_token', input.tiktokAccessToken.trim());
    }
    if (input.tiktokMode === 'mock') {
      db.setSetting('tiktokConnected', 'true');
    }
    db.logActivity(
      'Lưu cấu hình TikTok',
      `Chế độ: ${input.tiktokMode.toUpperCase()} · Kênh: ${input.tiktokUsername}`,
      'system',
      'info'
    );
    return db.getSettings();
  });

  ipcMain.handle('tiktok:testConnection', async () => {
    return tiktok.testConnection();
  });

  ipcMain.handle('tiktok:publishVideo', async (_event, filePath: unknown, caption: unknown) => {
    const fp = z.string().min(1).parse(filePath);
    const cap = z.string().parse(caption);
    return tiktok.publishVideo(fp, cap);
  });

  ipcMain.handle('tiktok:oauthLogin', async (_event, clientKey: unknown, clientSecret: unknown) => {
    const k = z.string().min(4).parse(clientKey);
    const s = z.string().min(4).parse(clientSecret);
    return tiktok.oauthLogin(k, s);
  });

  // Settings
  ipcMain.handle('settings:get', () => db.getSettings());

  ipcMain.handle('settings:saveGeminiKey', (_event, apiKey: unknown) => {
    const key = z.string().min(10, 'Gemini API Key không hợp lệ').parse(apiKey);
    secretStore.setSecret('gemini_api_key', key);
    db.logActivity('Đã lưu Gemini API Key', 'Khóa API được mã hóa an toàn bằng Windows DPAPI (safeStorage).', 'system', 'success');
    return db.getSettings();
  });

  ipcMain.handle('settings:clearGeminiKey', () => {
    secretStore.clearSecret('gemini_api_key');
    db.logActivity('Đã xóa Gemini API Key', 'Hệ thống chuyển sang chế độ bản xem trước Demo cho đến khi nhập khóa mới.', 'system', 'warning');
    return db.getSettings();
  });

  ipcMain.handle('settings:saveBrand', (_event, rawInput: unknown) => {
    const input = BrandSettingsSchema.parse(rawInput);
    return db.saveBrandSettings(input);
  });

  // System
  ipcMain.handle('system:listLogs', (_event, limit?: unknown) => {
    const max = typeof limit === 'number' && limit > 0 ? Math.min(limit, 200) : 50;
    return db.listLogs(max);
  });

  ipcMain.handle('system:exportData', async () => {
    const win = getMainWindow();
    const saveOptions = {
      title: 'Xuất bản sao lưu dữ liệu AI Marketing Pro',
      defaultPath: `ai-marketing-pro-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    };
    const saveRes = win
      ? await dialog.showSaveDialog(win, saveOptions)
      : await dialog.showSaveDialog(saveOptions);
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, message: 'Đã hủy thao tác xuất dữ liệu.' };
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: db.getSettings(),
      posts: db.listPosts(),
      logs: db.listLogs(200),
    };
    fs.writeFileSync(saveRes.filePath, JSON.stringify(payload, null, 2), 'utf-8');
    db.logActivity('Xuất sao lưu dữ liệu', `Đã lưu tệp tại ${saveRes.filePath}`, 'system', 'success');
    return { ok: true, filePath: saveRes.filePath, message: 'Đã xuất dữ liệu thành công!' };
  });

  ipcMain.handle('system:resetSeed', () => {
    db.resetSeedData();
    return { ok: true, message: 'Đã xóa sạch dữ liệu mẫu demo. Hệ thống chỉ hiển thị dữ liệu thật.' };
  });

  ipcMain.handle('system:revealFile', (_event, filePath: unknown) => {
    const fp = z.string().min(1).parse(filePath);
    shell.showItemInFolder(fp);
    return { ok: true };
  });

  // Target Groups (1-Click Safe Group Posting Assistant)
  ipcMain.handle('groups:list', () => db.listTargetGroups());

  ipcMain.handle('groups:create', (_event, rawInput: unknown) => {
    const input = z
      .object({
        name: z.string().min(2, 'Vui lòng nhập tên nhóm'),
        url: z.string().url('Vui lòng dán đúng đường dẫn URL nhóm Facebook (https://...)'),
        area: z.string().optional(),
        notes: z.string().optional(),
      })
      .parse(rawInput);
    return db.createTargetGroup(input);
  });

  ipcMain.handle('groups:delete', (_event, id: unknown) => {
    const groupId = z.string().min(1).parse(id);
    db.deleteTargetGroup(groupId);
    return { ok: true };
  });

  ipcMain.handle('groups:generateVariant', async (_event, rawInput: unknown) => {
    const input = z
      .object({
        groupId: z.string().min(1),
        topic: z.string().min(2),
        style: z.string().optional(),
      })
      .parse(rawInput);
    const group = db.getTargetGroupById(input.groupId);
    if (!group) throw new Error('Không tìm thấy nhóm mục tiêu.');
    return gemini.generateGroupVariant({
      groupId: group.id,
      groupName: group.name,
      area: group.area,
      notes: group.notes,
      topic: input.topic,
      style: input.style,
    });
  });

  ipcMain.handle('groups:openAndCopy', async (_event, groupId: unknown, content: unknown) => {
    const id = z.string().min(1).parse(groupId);
    const text = z.string().parse(content);
    const group = db.getTargetGroupById(id);
    if (!group) {
      return { ok: false, message: 'Không tìm thấy nhóm Facebook này.' };
    }
    if (text.trim()) {
      clipboard.writeText(text.trim());
    }
    await shell.openExternal(group.url);
    const updated = db.markTargetGroupPosted(id);
    return {
      ok: true,
      group: updated ?? group,
      message: `Đã copy bài viết & mở nhóm "${group.name}"! Chỉ cần bấm Ctrl+V và đính kèm ảnh/video rồi Đăng.`,
    };
  });

  ipcMain.handle('groups:openImagesFolder', async () => {
    const candidates = [
      path.join(process.cwd(), 'docs', 'assets'),
      path.join(process.cwd(), 'cloud-autopilot', 'images'),
      path.join(__dirname, '..', '..', '..', 'docs', 'assets'),
    ];
    for (const dir of candidates) {
      if (fs.existsSync(dir)) {
        await shell.openPath(dir);
        return { ok: true, path: dir };
      }
    }
    return { ok: false };
  });

  ipcMain.handle('groups:listImages', () => {
    const { repoRoot } = resolveMenuConfigPath();
    const assetsDir = path.join(repoRoot, 'docs', 'assets');
    if (!fs.existsSync(assetsDir)) return [];
    const files = fs
      .readdirSync(assetsDir)
      .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f) && f.toLowerCase() !== 'logo.jpg')
      .sort();

    return files.map((name) => {
      const filePath = path.join(assetsDir, name);
      const ext = path.extname(name).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const b64 = fs.readFileSync(filePath).toString('base64');
      return {
        name,
        filePath,
        dataUrl: `data:${mime};base64,${b64}`,
      };
    });
  });

  ipcMain.handle('groups:copyImage', (_event, rawPath: unknown) => {
    const fp = z.string().min(1).parse(rawPath);
    if (!fs.existsSync(fp)) {
      return { ok: false, message: 'Không tìm thấy file ảnh này.' };
    }
    const img = nativeImage.createFromPath(fp);
    if (img.isEmpty()) {
      return { ok: false, message: 'Không đọc được dữ liệu ảnh để copy.' };
    }
    clipboard.writeImage(img);
    return {
      ok: true,
      message: `Đã copy ảnh "${path.basename(fp)}"! Quay sang ô đăng bài Facebook bấm Ctrl+V là ảnh tự dính vào bài ngay!`,
    };
  });

  // Website & Menu Manager (synced to docs/menu-config.json -> GitHub Pages)
  const resolveMenuConfigPath = (): { repoRoot: string; configPath: string } => {
    const candidates = [
      process.cwd(),
      path.resolve(__dirname, '..', '..', '..'),
    ];
    for (const root of candidates) {
      const p = path.join(root, 'docs', 'menu-config.json');
      if (fs.existsSync(p)) {
        return { repoRoot: root, configPath: p };
      }
    }
    return {
      repoRoot: process.cwd(),
      configPath: path.join(process.cwd(), 'docs', 'menu-config.json'),
    };
  };

  ipcMain.handle('website:getConfig', () => {
    const { repoRoot, configPath } = resolveMenuConfigPath();
    const raw = fs.readFileSync(configPath, 'utf-8').replace(/^\uFEFF/, '');
    const assetsDir = path.join(repoRoot, 'docs', 'assets');
    let assets: string[] = [];
    if (fs.existsSync(assetsDir)) {
      assets = fs
        .readdirSync(assetsDir)
        .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f) && f.toLowerCase() !== 'logo.jpg')
        .sort()
        .map((f) => `./assets/${f}`);
    }
    return { config: JSON.parse(raw), liveUrl: WEBSITE_LIVE_URL, assets };
  });

  ipcMain.handle('website:pickImage', async () => {
    const win = getMainWindow();
    const openOptions: Electron.OpenDialogOptions = {
      title: 'Chọn ảnh món ăn cho Website',
      properties: ['openFile'],
      filters: [{ name: 'Hình ảnh', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    };
    const res = win
      ? await dialog.showOpenDialog(win, openOptions)
      : await dialog.showOpenDialog(openOptions);

    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, message: 'Đã hủy chọn ảnh.' };
    }

    const srcFile = res.filePaths[0];
    const ext = path.extname(srcFile).toLowerCase() || '.jpg';
    const safeBase = path
      .basename(srcFile, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 28) || 'mon';

    const { repoRoot } = resolveMenuConfigPath();
    const assetsDir = path.join(repoRoot, 'docs', 'assets');
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }

    // Auto-optimize uploaded images to ultra-lightweight <=640px WebP so mobile loads instantaneously
    const optFileName = `${safeBase}-${Date.now().toString().slice(-4)}.webp`;
    const optDestPath = path.join(assetsDir, optFileName);
    let finalFileName = optFileName;
    try {
      await execFileAsync('ffmpeg', [
        '-y',
        '-loglevel',
        'error',
        '-i',
        srcFile,
        '-vf',
        "scale='min(640,iw)':-2",
        '-c:v',
        'libwebp',
        '-quality',
        '76',
        '-compression_level',
        '6',
        optDestPath,
      ]);
      if (!fs.existsSync(optDestPath) || fs.statSync(optDestPath).size < 500) {
        throw new Error('Optimized output empty');
      }
    } catch {
      finalFileName = `${safeBase}-${Date.now().toString().slice(-4)}${ext}`;
      fs.copyFileSync(srcFile, path.join(assetsDir, finalFileName));
    }

    return {
      ok: true,
      imagePath: `./assets/${finalFileName}`,
      fileName: finalFileName,
      message: `Đã nén tối ưu & thêm ảnh "${finalFileName}"! Bấm "Lưu & Cập nhật lên Web" để đẩy lên banhgionhalam.com.`,
    };
  });

  ipcMain.handle('website:pickVideo', async () => {
    const win = getMainWindow();
    const openOptions: Electron.OpenDialogOptions = {
      title: 'Chọn video quy trình làm bánh (MP4 / MOV)',
      properties: ['openFile'],
      filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'webm', 'm4v'] }],
    };
    const res = win
      ? await dialog.showOpenDialog(win, openOptions)
      : await dialog.showOpenDialog(openOptions);

    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, message: 'Đã hủy chọn video.' };
    }

    const srcFile = res.filePaths[0];
    const { repoRoot } = resolveMenuConfigPath();
    const assetsDir = path.join(repoRoot, 'docs', 'assets');
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }

    const fileName = `video-quy-trinh-${Date.now().toString().slice(-4)}.mp4`;
    const destPath = path.join(assetsDir, fileName);

    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-i',
          srcFile,
          '-vf',
          "scale='min(720,iw)':-2",
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '28',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-movflags',
          '+faststart',
          destPath,
        ],
        { timeout: 180_000 }
      );
      if (!fs.existsSync(destPath) || fs.statSync(destPath).size < 1000) {
        throw new Error('Video nén bị rỗng');
      }
    } catch {
      fs.copyFileSync(srcFile, destPath);
    }

    const sizeMb = (fs.statSync(destPath).size / (1024 * 1024)).toFixed(2);
    return {
      ok: true,
      videoPath: `./assets/${fileName}`,
      fileName,
      sizeMb,
      message: `Đã nén video "${fileName}" (${sizeMb} MB)! Bấm "Lưu & Cập nhật lên Web" để phát trên banhgionhalam.com.`,
    };
  });

  ipcMain.handle('website:saveAndPublish', async (_event, rawConfig: unknown) => {
    const schema = z.object({
      brandName: z.string().min(1),
      tagline: z.string(),
      phone: z.string().min(6),
      zaloUrl: z.string(),
      facebookUrl: z.string(),
      messengerUrl: z.string(),
      tiktokUrl: z.string(),
      area: z.string(),
      openHours: z.string(),
      shippingNote: z.string(),
      promoBanner: z.string(),
      items: z.array(
        z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          price: z.number().nonnegative(),
          badge: z.string(),
          description: z.string(),
          image: z.string(),
        })
      ),
      gallery: z
        .array(
          z.object({
            id: z.string().min(1),
            image: z.string().min(1),
            caption: z.string(),
          })
        )
        .optional(),
      video: z
        .object({
          enabled: z.boolean(),
          title: z.string(),
          subtitle: z.string(),
          url: z.string(),
          poster: z.string(),
        })
        .optional(),
    });
    const config = schema.parse(rawConfig);
    const { repoRoot, configPath } = resolveMenuConfigPath();
    fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf-8');

    try {
      await execFileAsync('git', ['add', 'docs/menu-config.json', 'docs/assets'], { cwd: repoRoot });
      await execFileAsync('git', ['commit', '-m', 'chore: update website menu & prices from Desktop App'], {
        cwd: repoRoot,
      }).catch(() => {
        // Ignore if nothing changed
      });
      await execFileAsync('git', ['push', 'origin', 'main'], { cwd: repoRoot });
      db.logActivity(
        'Cập nhật Website & Menu thành công',
        `Đã đồng bộ ${config.items.length} món lên GitHub Pages (${WEBSITE_LIVE_URL})`,
        'system',
        'success'
      );
      return {
        ok: true,
        liveUrl: WEBSITE_LIVE_URL,
        message: 'Đã lưu & đẩy Menu mới lên Website thật (GitHub Pages cập nhật sau ~30 giây)!',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đẩy Git';
      db.logActivity('Lưu Menu cục bộ (chưa push Git)', msg, 'system', 'warning');
      return {
        ok: true,
        liveUrl: WEBSITE_LIVE_URL,
        message: `Đã lưu menu cục bộ thành công (chưa đẩy Git được: ${msg.slice(0, 80)}).`,
      };
    }
  });

  ipcMain.handle('website:openLive', async () => {
    await shell.openExternal(WEBSITE_LIVE_URL);
    return { ok: true };
  });

  ipcMain.handle('website:copyUrl', () => {
    clipboard.writeText(WEBSITE_LIVE_URL);
    return { ok: true, url: WEBSITE_LIVE_URL };
  });

  // Meta Marketing API (Chạy Ads trực tiếp trên App Desktop)
  ipcMain.handle('ads:getConfig', () => ads.getConfig());

  ipcMain.handle('ads:saveConfig', (_event, rawInput: unknown) => {
    const input = z
      .object({
        adAccountId: z.string().min(4, 'Vui lòng nhập Ad Account ID hợp lệ'),
        accessToken: z.string().optional(),
      })
      .parse(rawInput);
    return ads.saveConfig(input);
  });

  ipcMain.handle('ads:getOverview', async (_event, rawPreset?: unknown) => {
    const preset = z
      .enum(['today', 'last_7d', 'last_14d', 'last_30d', 'maximum'])
      .optional()
      .parse(rawPreset);
    return ads.fetchOverview(preset ?? 'last_7d');
  });

  ipcMain.handle('ads:toggleCampaign', async (_event, campaignId: unknown, nextStatus: unknown) => {
    const id = z.string().min(1).parse(campaignId);
    const st = z.enum(['ACTIVE', 'PAUSED']).parse(nextStatus);
    return ads.toggleCampaign(id, st);
  });

  ipcMain.handle('ads:createCampaign', async (_event, rawInput: unknown) => {
    const input = z
      .object({
        name: z.string().min(2, 'Tên chiến dịch tối thiểu 2 ký tự'),
        objective: z.enum(['OUTCOME_ENGAGEMENT', 'OUTCOME_TRAFFIC', 'OUTCOME_AWARENESS']),
        dailyBudgetVnd: z.number().min(0),
        status: z.enum(['PAUSED', 'ACTIVE']),
      })
      .parse(rawInput);
    return ads.createCampaign(input);
  });

  ipcMain.handle('ads:generateAdCopy', async (_event, rawTopic?: unknown) => {
    const topic = z.string().optional().parse(rawTopic);
    return ads.generateAdCopy(topic);
  });

  ipcMain.handle('ads:pickAdImage', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const dialogOpts: Electron.OpenDialogOptions = {
      title: 'Chọn ảnh chạy Quảng Cáo Facebook (JPG/PNG)',
      properties: ['openFile'],
      filters: [{ name: 'Ảnh quảng cáo', extensions: ['jpg', 'jpeg', 'png'] }],
    };
    const res = win ? await dialog.showOpenDialog(win, dialogOpts) : await dialog.showOpenDialog(dialogOpts);
    if (res.canceled || !res.filePaths[0]) {
      return { ok: false };
    }
    const filePath = res.filePaths[0];
    return { ok: true, filePath, fileName: path.basename(filePath) };
  });

  ipcMain.handle('ads:launchFullAd', async (_event, rawInput: unknown) => {
    const input = z
      .object({
        campaignName: z.string().min(2, 'Tên chiến dịch tối thiểu 2 ký tự'),
        goal: z.enum(['messages', 'awareness']).optional(),
        dailyBudgetVnd: z.number().min(25000, 'Ngân sách tối thiểu 25.000đ/ngày'),
        radiusKm: z.number().min(1).max(80),
        ageMin: z.number().min(18).max(65),
        ageMax: z.number().min(18).max(65),
        primaryText: z.string().min(10, 'Nội dung bài quảng cáo tối thiểu 10 ký tự'),
        headline: z.string().min(3, 'Tiêu đề tối thiểu 3 ký tự'),
        imagePath: z.string().optional(),
        status: z.enum(['PAUSED', 'ACTIVE']),
      })
      .parse(rawInput);
    return ads.launchFullAd(input);
  });

  ipcMain.handle('ads:openBilling', () => ads.openBilling());
  ipcMain.handle('ads:openAdsManager', () => ads.openAdsManager());

  ipcMain.handle('ads:analyzeWithAi', async (_event, rawPreset?: unknown) => {
    const preset = z
      .enum(['today', 'last_7d', 'last_14d', 'last_30d', 'maximum'])
      .optional()
      .parse(rawPreset);
    return ads.analyzeWithAi(preset ?? 'last_7d');
  });
}
