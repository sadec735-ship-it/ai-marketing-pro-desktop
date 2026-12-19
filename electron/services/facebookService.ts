import fs from 'node:fs';
import path from 'node:path';
import type { PublishResult, TestFacebookResult } from '../../shared/types';
import { LocalDatabase } from './database';
import { SecretStore } from './secretStore';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const GRAPH_VIDEO_BASE = 'https://graph-video.facebook.com/v21.0';

export class FacebookService {
  constructor(
    private db: LocalDatabase,
    private secretStore: SecretStore
  ) {}

  public async testConnection(): Promise<TestFacebookResult> {
    const settings = this.db.getSettings();

    if (settings.facebookMode === 'mock') {
      await new Promise((r) => setTimeout(r, 300));
      this.db.setSetting('facebookConnected', 'true');
      this.db.logActivity(
        'Kiểm tra kết nối Facebook (Mock Mode)',
        `Đang chạy chế độ Test/Mock cho Fanpage "${settings.facebookPageName}".`,
        'facebook',
        'success'
      );
      return {
        ok: true,
        mode: 'mock',
        pageName: settings.facebookPageName || 'Bánh Nhà Làm (Mock Page)',
        message: 'Kết nối thành công ở chế độ Test/Mock! Bạn có thể thử tự động đăng bài ngay mà chưa cần Meta App.',
      };
    }

    const pageId = settings.facebookPageId.trim();
    const token = this.secretStore.getSecret('facebook_access_token');
    if (!pageId || !token) {
      this.db.setSetting('facebookConnected', 'false');
      return {
        ok: false,
        mode: 'live',
        pageName: settings.facebookPageName,
        message: 'Thiếu Facebook Page ID hoặc Page Access Token cho chế độ Live.',
      };
    }

    try {
      const url = `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}?fields=id,name,fan_count&access_token=${encodeURIComponent(token)}`;
      const response = await fetch(url, { method: 'GET' });
      const data = (await response.json()) as { id?: string; name?: string; error?: { message?: string } };

      if (!response.ok || data.error) {
        const errMsg = data.error?.message ?? `HTTP ${response.status}`;
        this.db.setSetting('facebookConnected', 'false');
        this.db.logActivity('Lỗi kết nối Facebook Graph API', errMsg, 'facebook', 'error');
        return {
          ok: false,
          mode: 'live',
          pageName: settings.facebookPageName,
          message: `Không thể kết nối Graph API: ${errMsg}`,
        };
      }

      const resolvedName = data.name || settings.facebookPageName;
      this.db.setSetting('facebookPageName', resolvedName);
      this.db.setSetting('facebookConnected', 'true');
      this.db.logActivity(
        'Kết nối Facebook Fanpage thành công',
        `Page: ${resolvedName} (ID: ${data.id})`,
        'facebook',
        'success'
      );
      return {
        ok: true,
        mode: 'live',
        pageName: resolvedName,
        message: `Đã kết nối thật tới Fanpage "${resolvedName}" (ID: ${data.id}).`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi mạng khi gọi Facebook Graph API';
      this.db.setSetting('facebookConnected', 'false');
      this.db.logActivity('Lỗi kết nối Facebook Graph API', message, 'facebook', 'error');
      return {
        ok: false,
        mode: 'live',
        pageName: settings.facebookPageName,
        message,
      };
    }
  }

  private async resolvePageAccessToken(pageId: string, token: string): Promise<string> {
    try {
      const url = `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}?fields=access_token&access_token=${encodeURIComponent(token)}`;
      const res = await fetch(url, { method: 'GET' });
      const data = (await res.json()) as { access_token?: string };
      if (res.ok && data.access_token) {
        return data.access_token;
      }
    } catch {
      // Fall back to original token
    }
    return token;
  }

  public async publishPost(postId: string): Promise<PublishResult> {
    const post = this.db.getPostById(postId);
    if (!post) {
      return { ok: false, mode: 'mock', message: 'Không tìm thấy bài viết để đăng.' };
    }

    const settings = this.db.getSettings();
    const fullMessage = [post.body.trim(), post.hashtags.trim()].filter(Boolean).join('\n\n');

    if (settings.facebookMode === 'mock') {
      await new Promise((r) => setTimeout(r, 450));
      const externalId = `fb_mock_${Date.now()}`;
      const updated = this.db.markPostPublished(post.id, externalId, 'mock');
      this.db.logActivity(
        `Đã đăng bài lên Facebook (Mock)`,
        `"${post.title}" · ID giả lập: ${externalId}`,
        'facebook',
        'success'
      );
      return {
        ok: true,
        mode: 'mock',
        externalPostId: externalId,
        message: `Đã đăng thành công ở chế độ Test/Mock (${externalId}).`,
        post: updated,
      };
    }

    const pageId = settings.facebookPageId.trim();
    const token = this.secretStore.getSecret('facebook_access_token');
    if (!pageId || !token) {
      const msg = 'Chưa cấu hình Facebook Page ID hoặc Page Access Token cho chế độ Live.';
      this.db.markPostFailed(post.id, msg);
      this.db.logActivity('Đăng bài Facebook thất bại', msg, 'facebook', 'error');
      return { ok: false, mode: 'live', message: msg };
    }

    try {
      const effectiveToken = await this.resolvePageAccessToken(pageId, token);
      const hasImage = Boolean(post.imageUrl && /^https?:\/\//i.test(post.imageUrl));
      const endpoint = hasImage
        ? `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}/photos`
        : `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}/feed`;

      const params = new URLSearchParams();
      params.set('access_token', effectiveToken);
      if (hasImage && post.imageUrl) {
        params.set('url', post.imageUrl);
        params.set('caption', fullMessage);
      } else {
        params.set('message', fullMessage);
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });

      const data = (await response.json()) as { id?: string; post_id?: string; error?: { message?: string } };
      if (!response.ok || data.error) {
        const rawErr = data.error?.message ?? `HTTP ${response.status}`;
        const errMsg = /publish_actions/i.test(rawErr)
          ? 'Token đang dùng là User Token (chưa phải Page Access Token của Fanpage). Hãy gỡ app banhnhalaam tại facebook.com/settings?tab=business_tools rồi bấm Generate Access Token tích chọn Fanpage "Bánh Nhà Làm" để lấy Page Access Token!'
          : rawErr;
        this.db.markPostFailed(post.id, errMsg);
        this.db.logActivity('Đăng bài Facebook thất bại', `${post.title}: ${errMsg}`, 'facebook', 'error');
        return { ok: false, mode: 'live', message: `Lỗi Graph API: ${errMsg}` };
      }

      const externalId = data.post_id || data.id || `fb_live_${Date.now()}`;
      const updated = this.db.markPostPublished(post.id, externalId, 'live');
      this.db.logActivity(
        'Đã đăng bài lên Facebook (Live)',
        `"${post.title}" · Facebook Post ID: ${externalId}`,
        'facebook',
        'success'
      );
      return {
        ok: true,
        mode: 'live',
        externalPostId: externalId,
        message: `Đã đăng bài thật lên Facebook Fanpage (ID: ${externalId}).`,
        post: updated,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi mạng khi đăng bài Facebook';
      this.db.markPostFailed(post.id, errMsg);
      this.db.logActivity('Đăng bài Facebook thất bại', `${post.title}: ${errMsg}`, 'facebook', 'error');
      return { ok: false, mode: 'live', message: errMsg };
    }
  }

  public async publishVideo(filePath: string, caption: string): Promise<PublishResult> {
    if (!fs.existsSync(filePath)) {
      return { ok: false, mode: 'mock', message: 'Không tìm thấy file video .mp4 để đăng.' };
    }

    const settings = this.db.getSettings();
    if (settings.facebookMode === 'mock') {
      await new Promise((r) => setTimeout(r, 450));
      const externalId = `fb_mock_video_${Date.now()}`;
      this.db.logActivity('Đăng Video Facebook (Mock)', `File: ${path.basename(filePath)} · ID: ${externalId}`, 'facebook', 'success');
      return {
        ok: true,
        mode: 'mock',
        externalPostId: externalId,
        message: `Đã đăng video thành công ở chế độ Test/Mock (${externalId}).`,
      };
    }

    const pageId = settings.facebookPageId.trim();
    const token = this.secretStore.getSecret('facebook_access_token');
    if (!pageId || !token) {
      return { ok: false, mode: 'live', message: 'Thiếu Facebook Page ID hoặc Page Access Token cho chế độ Live.' };
    }

    try {
      const effectiveToken = await this.resolvePageAccessToken(pageId, token);
      const buffer = fs.readFileSync(filePath);
      const form = new FormData();
      form.append('access_token', effectiveToken);
      form.append('description', caption);
      form.append('source', new Blob([buffer], { type: 'video/mp4' }), path.basename(filePath));

      const response = await fetch(`${GRAPH_VIDEO_BASE}/${encodeURIComponent(pageId)}/videos`, {
        method: 'POST',
        body: form,
      });

      const data = (await response.json()) as { id?: string; error?: { message?: string } };
      if (!response.ok || data.error) {
        const errMsg = data.error?.message ?? `HTTP ${response.status}`;
        this.db.logActivity('Đăng Video Facebook thất bại', errMsg, 'facebook', 'error');
        return { ok: false, mode: 'live', message: `Lỗi Graph API Video: ${errMsg}` };
      }

      const externalId = data.id || `fb_video_${Date.now()}`;
      this.db.logActivity(
        'Đã đăng Video lên Facebook (Live)',
        `File: ${path.basename(filePath)} · Video ID: ${externalId}`,
        'facebook',
        'success'
      );
      return {
        ok: true,
        mode: 'live',
        externalPostId: externalId,
        message: `Đã đăng Video thật lên Fanpage "${settings.facebookPageName}" (Video ID: ${externalId})!`,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi mạng khi tải video lên Facebook';
      this.db.logActivity('Đăng Video Facebook thất bại', errMsg, 'facebook', 'error');
      return { ok: false, mode: 'live', message: errMsg };
    }
  }
}
