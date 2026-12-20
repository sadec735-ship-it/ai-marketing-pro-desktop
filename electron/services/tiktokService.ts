import { shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { PublishResult, TestFacebookResult } from '../../shared/types';
import { LocalDatabase } from './database';
import { SecretStore } from './secretStore';

export class TikTokService {
  constructor(
    private db: LocalDatabase,
    private secretStore: SecretStore
  ) {}

  public async refreshAccessToken(): Promise<string | null> {
    const refreshToken = this.secretStore.getSecret('tiktok_refresh_token');
    const clientKey = this.secretStore.getSecret('tiktok_client_key');
    const clientSecret = this.secretStore.getSecret('tiktok_client_secret');
    if (!refreshToken || !clientKey || !clientSecret) return null;

    try {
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
      const data = (await res.json()) as { access_token?: string; refresh_token?: string };
      if (!res.ok || !data.access_token) return null;

      this.secretStore.setSecret('tiktok_access_token', data.access_token);
      if (data.refresh_token) {
        this.secretStore.setSecret('tiktok_refresh_token', data.refresh_token);
      }
      this.db.logActivity('Tự động gia hạn Token TikTok', 'Đã làm mới TikTok Access Token thành công bằng Refresh Token.', 'system', 'info');
      return data.access_token;
    } catch {
      return null;
    }
  }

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

    const fetchUserInfo = async (tok: string) => {
      const res = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', {
        method: 'GET',
        headers: { Authorization: `Bearer ${tok}` },
      });
      const data = (await res.json()) as {
        data?: { user?: { display_name?: string; open_id?: string } };
        error?: { code?: string; message?: string };
      };
      return { res, data };
    };

    try {
      let { res, data } = await fetchUserInfo(token);
      if ((!res.ok || (data.error && data.error.code !== 'ok')) && /token|unauthorized|401/i.test(`${data.error?.code} ${data.error?.message} ${res.status}`)) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          ({ res, data } = await fetchUserInfo(refreshed));
        }
      }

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

      const doInit = async (tok: string) => {
        const initRes = await fetch(initUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tok}`,
            'Content-Type': 'application/json; charset=UTF-8',
          },
          body: JSON.stringify(initBody),
        });
        const initData = (await initRes.json()) as {
          data?: { upload_url?: string; publish_id?: string };
          error?: { code?: string; message?: string };
        };
        return { initRes, initData };
      };

      let { initRes, initData } = await doInit(token);
      if ((!initRes.ok || (initData.error && initData.error.code !== 'ok')) && /token|unauthorized|401/i.test(`${initData.error?.code} ${initData.error?.message} ${initRes.status}`)) {
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          ({ initRes, initData } = await doInit(refreshed));
        }
      }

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

  public async oauthLogin(
    clientKey: string,
    clientSecret: string
  ): Promise<{ ok: boolean; accessToken?: string; refreshToken?: string; message: string }> {
    const key = clientKey.trim();
    const secret = clientSecret.trim();
    if (!key || !secret) {
      return { ok: false, message: 'Vui lòng nhập đủ Client Key và Client Secret từ TikTok Sandbox/Production.' };
    }

    const redirectUri = 'http://localhost:3456/callback';
    const state = crypto.randomBytes(12).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('hex');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('hex');

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: { ok: boolean; accessToken?: string; refreshToken?: string; message: string }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        server.close();
        resolve(result);
      };

      const server = http.createServer(async (req, res) => {
        try {
          const urlObj = new URL(req.url || '/', 'http://localhost:3456');
          if (urlObj.pathname !== '/callback') {
            res.writeHead(404);
            res.end('Not found');
            return;
          }

          const code = urlObj.searchParams.get('code');
          const errParam = urlObj.searchParams.get('error_description') || urlObj.searchParams.get('error');
          if (errParam || !code) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h2>Đăng nhập TikTok bị hủy hoặc lỗi. Bạn có thể đóng tab này.</h2>');
            finish({ ok: false, message: `TikTok trả về lỗi: ${errParam || 'Không nhận được mã code'}` });
            return;
          }

          const params = new URLSearchParams();
          params.set('client_key', key);
          params.set('client_secret', secret);
          params.set('code', code);
          params.set('grant_type', 'authorization_code');
          params.set('redirect_uri', redirectUri);
          params.set('code_verifier', codeVerifier);

          const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params.toString(),
          });
          const tokenData = (await tokenRes.json()) as {
            access_token?: string;
            refresh_token?: string;
            error_description?: string;
            error?: string;
          };

          if (!tokenRes.ok || !tokenData.access_token) {
            const errMsg = tokenData.error_description || tokenData.error || `HTTP ${tokenRes.status}`;
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(`<h2>Lỗi đổi Token TikTok: ${errMsg}</h2>`);
            finish({ ok: false, message: `Lỗi đổi Token TikTok: ${errMsg}` });
            return;
          }

          this.secretStore.setSecret('tiktok_access_token', tokenData.access_token);
          this.secretStore.setSecret('tiktok_client_key', key);
          this.secretStore.setSecret('tiktok_client_secret', secret);
          if (tokenData.refresh_token) {
            this.secretStore.setSecret('tiktok_refresh_token', tokenData.refresh_token);
          }
          this.db.setSetting('tiktokMode', 'live');
          this.db.setSetting('tiktokConnected', 'true');
          this.db.logActivity(
            'Đăng nhập OAuth TikTok thành công',
            'Đã lưu Access Token + Refresh Token (tự động gia hạn vĩnh viễn, mã hóa DPAPI).',
            'system',
            'success'
          );

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            '<div style="font-family:sans-serif;text-align:center;padding:48px"><h1>✅ Kết nối TikTok thành công!</h1><p>Đã kích hoạt tự động gia hạn Token (Refresh Token). Bạn có thể đóng tab này.</p></div>'
          );
          finish({
            ok: true,
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token,
            message: 'Đăng nhập TikTok thành công! Đã lưu Access Token + Refresh Token tự động gia hạn.',
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Lỗi xử lý OAuth TikTok';
          res.writeHead(500);
          res.end(msg);
          finish({ ok: false, message: msg });
        }
      });

      const timeout = setTimeout(() => {
        finish({ ok: false, message: 'Hết thời gian chờ đăng nhập TikTok (3 phút). Hãy thử bấm lại.' });
      }, 180_000);

      server.on('error', (err) => {
        finish({ ok: false, message: `Không thể mở cổng 3456: ${err.message}` });
      });

      server.listen(3456, '127.0.0.1', () => {
        const authUrl =
          `https://www.tiktok.com/v2/auth/authorize/?client_key=${encodeURIComponent(key)}` +
          `&scope=${encodeURIComponent('user.info.basic,video.upload,video.publish')}` +
          `&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}` +
          `&state=${state}&code_challenge=${codeChallenge}&code_challenge_method=S256`;
        void shell.openExternal(authUrl);
      });
    });
  }
}
