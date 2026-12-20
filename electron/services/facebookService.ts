import fs from 'node:fs';
import path from 'node:path';
import type { PublishResult, SyncLiveResult, TestFacebookResult } from '../../shared/types';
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

  public async syncLiveInsights(): Promise<SyncLiveResult> {
    const nowIso = new Date().toISOString();
    const settings = this.db.getSettings();

    if (settings.facebookMode !== 'live') {
      return {
        ok: false,
        syncedPosts: 0,
        followersCount: null,
        totalEngagement: 0,
        totalComments: 0,
        totalReach: 0,
        message: 'Facebook đang ở chế độ Test/Mock. Hãy bật chế độ Live (Graph API) để đồng bộ dữ liệu thật.',
        lastSyncedAt: nowIso,
      };
    }

    const pageId = settings.facebookPageId.trim();
    const token = this.secretStore.getSecret('facebook_access_token');
    if (!pageId || !token) {
      return {
        ok: false,
        syncedPosts: 0,
        followersCount: null,
        totalEngagement: 0,
        totalComments: 0,
        totalReach: 0,
        message: 'Thiếu Facebook Page ID hoặc Page Access Token để đồng bộ.',
        lastSyncedAt: nowIso,
      };
    }

    try {
      const effectiveToken = await this.resolvePageAccessToken(pageId, token);

      // 1. Fetch real Page followers & name
      let followersCount: number | null = null;
      const pageRes = await fetch(
        `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}?fields=id,name,followers_count,fan_count&access_token=${encodeURIComponent(effectiveToken)}`
      );
      const pageData = (await pageRes.json()) as {
        id?: string;
        name?: string;
        followers_count?: number;
        fan_count?: number;
        error?: { message?: string };
      };

      if (!pageRes.ok || pageData.error) {
        const errMsg = pageData.error?.message ?? `HTTP ${pageRes.status}`;
        this.db.logActivity('Đồng bộ Facebook thất bại', errMsg, 'facebook', 'error');
        return {
          ok: false,
          syncedPosts: 0,
          followersCount: null,
          totalEngagement: 0,
          totalComments: 0,
          totalReach: 0,
          message: `Không thể đồng bộ Facebook: ${errMsg}`,
          lastSyncedAt: nowIso,
        };
      }

      if (pageData.name) {
        this.db.setSetting('facebookPageName', pageData.name);
      }
      this.db.setSetting('facebookConnected', 'true');
      if (typeof pageData.followers_count === 'number') {
        followersCount = pageData.followers_count;
      } else if (typeof pageData.fan_count === 'number') {
        followersCount = pageData.fan_count;
      }
      if (followersCount !== null) {
        this.db.setSetting('facebookFollowersCount', String(followersCount));
      }

      // 2. Fetch real published posts & engagement (likes + comments + shares)
      const postsUrl = `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}/posts?fields=id,message,created_time,full_picture,shares,likes.summary(true),comments.summary(true)&limit=50&access_token=${encodeURIComponent(effectiveToken)}`;
      const postsRes = await fetch(postsUrl);
      const postsJson = (await postsRes.json()) as {
        data?: Array<{
          id: string;
          message?: string;
          created_time?: string;
          full_picture?: string;
          shares?: { count?: number };
          likes?: { summary?: { total_count?: number } };
          comments?: { summary?: { total_count?: number } };
        }>;
        error?: { message?: string };
      };

      const dailyEngFromPosts = new Map<string, number>();
      let syncedPosts = 0;
      let totalEngagement = 0;
      let totalComments = 0;

      if (postsRes.ok && Array.isArray(postsJson.data)) {
        for (const p of postsJson.data) {
          const likes = p.likes?.summary?.total_count ?? 0;
          const comments = p.comments?.summary?.total_count ?? 0;
          const shares = p.shares?.count ?? 0;
          const engagement = likes + comments + shares;

          const rawMsg = (p.message || '').trim();
          const firstLine = rawMsg.split(/\r?\n/).find((l) => l.trim().length > 0) || `Bài đăng Fanpage (${p.id.slice(-6)})`;
          const title = firstLine.length > 90 ? `${firstLine.slice(0, 87)}...` : firstLine;
          const hashtagMatches = rawMsg.match(/#[\p{L}\p{N}_]+/gu) ?? [];
          const hashtags = hashtagMatches.join(' ');
          const publishedAt = p.created_time ? new Date(p.created_time).toISOString() : nowIso;

          this.db.upsertSyncedFacebookPost({
            externalPostId: p.id,
            title,
            body: rawMsg || '(Bài đăng hình ảnh / video trên Fanpage)',
            hashtags,
            imageUrl: p.full_picture ?? null,
            publishedAt,
            reach: 0,
            engagement,
            commentsCount: comments,
          });

          const d = new Date(publishedAt);
          const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          dailyEngFromPosts.set(dateKey, (dailyEngFromPosts.get(dateKey) ?? 0) + engagement);

          syncedPosts += 1;
          totalEngagement += engagement;
          totalComments += comments;
        }
      }

      // 3. Optionally fetch Page daily Insights (gracefully skipped if page <100 fans or no read_insights scope)
      const dailyReachFromInsights = new Map<string, number>();
      const dailyEngFromInsights = new Map<string, number>();
      try {
        const untilUnix = Math.floor(Date.now() / 1000);
        const sinceUnix = untilUnix - 30 * 86_400;
        const insightsUrl = `${GRAPH_API_BASE}/${encodeURIComponent(pageId)}/insights?metric=page_impressions_unique,page_post_engagements&period=day&since=${sinceUnix}&until=${untilUnix}&access_token=${encodeURIComponent(effectiveToken)}`;
        const insRes = await fetch(insightsUrl);
        const insJson = (await insRes.json()) as {
          data?: Array<{
            name: string;
            values?: Array<{ value?: number; end_time?: string }>;
          }>;
        };
        if (insRes.ok && Array.isArray(insJson.data)) {
          for (const metric of insJson.data) {
            for (const v of metric.values ?? []) {
              if (!v.end_time) continue;
              const d = new Date(v.end_time);
              const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              const num = typeof v.value === 'number' ? v.value : 0;
              if (metric.name === 'page_impressions_unique') {
                dailyReachFromInsights.set(dateKey, num);
              } else if (metric.name === 'page_post_engagements') {
                dailyEngFromInsights.set(dateKey, num);
              }
            }
          }
        }
      } catch {
        // Page Insights is optional; keep 0 reach instead of fabricating values
      }

      // 4. Rebuild 30-day real daily_metrics table
      const rows: Array<{ metricDate: string; label: string; reach: number; engagement: number }> = [];
      let totalReach = 0;
      const today = new Date();
      for (let i = 29; i >= 0; i -= 1) {
        const d = new Date(today.getTime() - i * 86_400_000);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const metricDate = `${yyyy}-${mm}-${dd}`;
        const label = `${dd}/${mm}`;
        const reach = dailyReachFromInsights.get(metricDate) ?? 0;
        const engagement = Math.max(
          dailyEngFromInsights.get(metricDate) ?? 0,
          dailyEngFromPosts.get(metricDate) ?? 0
        );
        totalReach += reach;
        rows.push({ metricDate, label, reach, engagement });
      }
      this.db.replaceDailyMetrics(rows);
      this.db.setSetting('lastLiveSyncAt', nowIso);

      const summaryMsg = `Đã đồng bộ thật từ Fanpage "${pageData.name || settings.facebookPageName}": ${syncedPosts} bài viết, ${totalEngagement} tương tác, ${totalComments} bình luận${followersCount !== null ? `, ${followersCount} người theo dõi` : ''}.`;
      this.db.logActivity('Đồng bộ dữ liệu thật từ Facebook', summaryMsg, 'facebook', 'success');

      return {
        ok: true,
        syncedPosts,
        followersCount,
        totalEngagement,
        totalComments,
        totalReach,
        message: summaryMsg,
        lastSyncedAt: nowIso,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi mạng khi đồng bộ Facebook Graph API';
      this.db.logActivity('Đồng bộ Facebook thất bại', errMsg, 'facebook', 'error');
      return {
        ok: false,
        syncedPosts: 0,
        followersCount: null,
        totalEngagement: 0,
        totalComments: 0,
        totalReach: 0,
        message: errMsg,
        lastSyncedAt: nowIso,
      };
    }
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
