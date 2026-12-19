import fs from 'node:fs';
import path from 'node:path';
import type { PublishResult, TestFacebookResult } from '../../shared/types';
import { LocalDatabase } from './database';
import { SecretStore } from './secretStore';

export class TikTokService {
  constructor(
    private db: LocalDatabase,
    private secretStore: SecretStore
  ) {}

  public async testConnection(): Promise<TestFacebookResult> {
    const settings = this.db.getSettings();

    if (settings.tiktokMode === 'mock') {
      await new Promise((r) => setTimeout(r, 300));
      this.db.setSetting('tiktokConnected', 'true');
      this.db.logActivity(
        'Kiểm tra kết nối TikTok (Mock Mode)',
        `Đang chạy chế độ Test/Mock cho kênh "${settings.tiktokUsername}".`,
        'system',
        'success'
      );
      return {
        ok: true,
        mode: 'mock',
        pageName: settings.tiktokUsername,
        message: 'Kết nối thành công ở chế độ Test/Mock! Bạn có thể thử đăng Video 9:16 ngay chưa cần TikTok Developer App.',
      };
    }

    const token = this.secretStore.getSecret('tiktok_access_token');
    if (!token) {
      this.db.setSetting('tiktokConnected', 'false');
      return {
        ok: false,
        mode: 'live',
        pageName: settings.tiktokUsername,
        message: 'Thiếu TikTok Access Token cho chế độ Live.',
      };
    }

    try {
      const res = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        data?: { user?: { display_name?: string; open_id?: string } };
        error?: { code?: string; message?: string };
      };

      if (!res.ok || (data.error && data.error.code !== 'ok')) {
        const errMsg = data.error?.message || `HTTP ${res.status}`;
        this.db.setSetting('tiktokConnected', 'false');
        this.db.logActivity('Lỗi kết nối TikTok API', errMsg, 'system', 'error');
        return {
          ok: false,
          mode: 'live',
          pageName: settings.tiktokUsername,
          message: `Không thể kết nối TikTok API: ${errMsg}`,
        };
      }

      const displayName = data.data?.user?.display_name || settings.tiktokUsername;
      this.db.setSetting('tiktokUsername', displayName);
      this.db.setSetting('tiktokConnected', 'true');
      this.db.logActivity('Kết nối TikTok thành công', `Kênh: ${displayName}`, 'system', 'success');
      return {
        ok: true,
        mode: 'live',
        pageName: displayName,
        message: `Đã kết nối thật tới kênh TikTok "${displayName}"!`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi mạng khi gọi TikTok API';
      this.db.setSetting('tiktokConnected', 'false');
      return { ok: false, mode: 'live', pageName: settings.tiktokUsername, message: msg };
    }
  }

  public async publishVideo(filePath: string, caption: string): Promise<PublishResult> {
    if (!fs.existsSync(filePath)) {
      return { ok: false, mode: 'mock', message: 'Không tìm thấy file video .mp4 để đăng lên TikTok.' };
    }

    const settings = this.db.getSettings();
    if (settings.tiktokMode === 'mock') {
      await new Promise((r) => setTimeout(r, 450));
      const mockId = `tt_mock_${Date.now()}`;
      this.db.logActivity('Đăng Video TikTok (Mock)', `File: ${path.basename(filePath)} · ID: ${mockId}`, 'system', 'success');
      return {
        ok: true,
        mode: 'mock',
        externalPostId: mockId,
        message: `Đã đăng Video TikTok thành công ở chế độ Test/Mock (${mockId}).`,
      };
    }

    const token = this.secretStore.getSecret('tiktok_access_token');
    if (!token) {
      return { ok: false, mode: 'live', message: 'Chưa cấu hình TikTok Access Token cho chế độ Live.' };
    }

    try {
      const buffer = fs.readFileSync(filePath);
      const videoSize = buffer.length;
      const initUrl = settings.tiktokDirectPost
        ? 'https://open.tiktokapis.com/v2/post/publish/video/init/'
        : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';

      const initBody = settings.tiktokDirectPost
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
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify(initBody),
      });
      const initData = (await initRes.json()) as {
        data?: { upload_url?: string; publish_id?: string };
        error?: { code?: string; message?: string };
      };

      if (!initRes.ok || (initData.error && initData.error.code !== 'ok')) {
        const errMsg = initData.error?.message || `HTTP ${initRes.status}`;
        this.db.logActivity('Đăng Video TikTok thất bại', errMsg, 'system', 'error');
        return { ok: false, mode: 'live', message: `Lỗi TikTok API: ${errMsg}` };
      }

      const uploadUrl = initData.data?.upload_url;
      const publishId = initData.data?.publish_id || `tt_${Date.now()}`;
      if (!uploadUrl) {
        return { ok: false, mode: 'live', message: 'TikTok API không trả về upload_url.' };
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
        return { ok: false, mode: 'live', message: `Lỗi tải file video lên TikTok: HTTP ${putRes.status}` };
      }

      const modeNote = settings.tiktokDirectPost ? 'Công khai' : 'Hộp thư nháp TikTok';
      this.db.logActivity('Đã đăng Video lên TikTok (Live)', `${modeNote} · ID: ${publishId}`, 'system', 'success');
      return {
        ok: true,
        mode: 'live',
        externalPostId: publishId,
        message: `Đã đẩy Video lên TikTok (${modeNote}) thành công! ID: ${publishId}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi mạng khi đăng Video TikTok';
      return { ok: false, mode: 'live', message: msg };
    }
  }
}
