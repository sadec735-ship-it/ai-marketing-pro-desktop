import React, { useState } from 'react';
import {
  CheckCircle2,
  Facebook,
  Info,
  KeyRound,
  Loader2,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { AppSettings, ContentPost, SocialPlatform, TestFacebookResult } from '../../shared/types';
import { getDesktopApi } from '../lib/api';
import { formatDateTime, formatNumber } from '../lib/format';

interface FacebookChannelViewProps {
  settings: AppSettings;
  posts: ContentPost[];
  onSettingsUpdated: (settings: AppSettings, toast?: string) => Promise<void>;
  onPublishNow: (id: string) => Promise<void>;
}

export function FacebookChannelView({
  settings,
  posts,
  onSettingsUpdated,
  onPublishNow,
}: FacebookChannelViewProps) {
  const [mode, setMode] = useState<'mock' | 'live'>(settings.facebookMode);
  const [pageId, setPageId] = useState(settings.facebookPageId);
  const [pageName, setPageName] = useState(settings.facebookPageName);
  const [accessToken, setAccessToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestFacebookResult | null>(null);

  const fbPosts = posts.filter((p) => p.platform === 'facebook');

  const handleSave = async () => {
    setSaving(true);
    try {
      const api = getDesktopApi();
      const updated = await api.facebook.saveConfig({
        facebookMode: mode,
        facebookPageId: pageId,
        facebookPageName: pageName,
        facebookAccessToken: accessToken.trim() || undefined,
      });
      setAccessToken('');
      await onSettingsUpdated(updated, 'Đã lưu cấu hình kết nối Facebook!');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const api = getDesktopApi();
      const res = await api.facebook.testConnection();
      setTestResult(res);
      const freshSettings = await api.settings.get();
      await onSettingsUpdated(freshSettings);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: Connection Config */}
      <div className="xl:col-span-6 space-y-4">
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#1877F2] flex items-center justify-center text-white font-bold">
                <Facebook className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">Kết nối Facebook Fanpage</h2>
                <p className="text-xs text-zinc-400">
                  Hỗ trợ Facebook Graph API v21.0 chính thức và chế độ Test/Mock an toàn
                </p>
              </div>
            </div>
            <span
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${
                settings.facebookConnected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  settings.facebookConnected ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
              {settings.facebookConnected ? 'Đã kết nối' : 'Chưa kết nối'}
            </span>
          </div>

          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('mock')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                mode === 'mock'
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                  : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5" /> Chế độ Test / Mock
              </div>
              <div className="text-[11px] opacity-80 mt-1">
                Chạy thử toàn bộ luồng AI → Duyệt → Lên lịch → Đăng bài mà chưa cần Meta App.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('live')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                mode === 'live'
                  ? 'bg-[#1877F2]/15 border-[#1877F2]/50 text-sky-200'
                  : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Chế độ Live (Graph API)
              </div>
              <div className="text-[11px] opacity-80 mt-1">
                Đăng bài thật trực tiếp lên Facebook Fanpage bằng Page Access Token chính thức.
              </div>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Tên Fanpage hiển thị</label>
              <input
                type="text"
                value={pageName}
                onChange={(e) => setPageName(e.target.value)}
                placeholder="VD: Bánh Nhà Làm - Thủ Công Mỗi Ngày"
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Facebook Page ID</label>
              <input
                type="text"
                value={pageId}
                onChange={(e) => setPageId(e.target.value)}
                placeholder="VD: 109283746500123"
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-zinc-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> Page Access Token (mã hóa bằng Windows DPAPI)
                </label>
                {settings.hasFacebookToken && (
                  <span className="text-[11px] text-emerald-400 font-mono">
                    Đã lưu: {settings.facebookTokenPreview}
                  </span>
                )}
              </div>
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={
                  settings.hasFacebookToken
                    ? 'Để trống nếu giữ nguyên token đã lưu, hoặc dán token mới...'
                    : 'Dán Facebook Page Access Token (có quyền pages_manage_posts)...'
                }
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-zinc-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Lưu cấu hình Facebook
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="px-4 py-2 rounded-lg bg-[#1e2129] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Kiểm tra kết nối
            </button>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>{testResult.message}</div>
            </div>
          )}
        </div>

        {/* Setup Guide */}
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-2 text-xs text-zinc-400">
          <div className="flex items-center gap-2 text-zinc-200 font-semibold">
            <Info className="w-4 h-4 text-sky-400" /> Hướng dẫn nhanh lấy Page Access Token (Live Mode)
          </div>
          <ol className="list-decimal list-inside space-y-1 leading-relaxed">
            <li>Truy cập Meta for Developers (developers.facebook.com) → tạo App loại Business.</li>
            <li>Mở công cụ Graph API Explorer → chọn Fanpage của bạn và cấp quyền <code>pages_manage_posts</code>, <code>pages_read_engagement</code>.</li>
            <li>Sao chép <strong>Page ID</strong> và <strong>Page Access Token</strong> dán vào form bên trên rồi chuyển sang chế độ Live.</li>
          </ol>
        </div>
      </div>

      {/* Right: Facebook Posts Feed */}
      <div className="xl:col-span-6 bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">
            Bài viết kênh Facebook ({fbPosts.length})
          </h2>
          <span className="text-xs text-zinc-500">Fanpage: {settings.facebookPageName}</span>
        </div>

        <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
          {fbPosts.map((post) => (
            <div
              key={post.id}
              className="p-3.5 rounded-xl bg-[#1c1f26] border border-zinc-800/80 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-zinc-100 truncate">{post.title}</div>
                <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">{post.body}</div>
                <div className="text-[11px] text-zinc-500 mt-1 flex items-center gap-2 flex-wrap">
                  <span className="uppercase">{post.status}</span>
                  {post.publishedAt && <span>• Đăng lúc {formatDateTime(post.publishedAt)}</span>}
                  {post.reach > 0 && (
                    <span className="text-emerald-400">• {formatNumber(post.reach)} tiếp cận</span>
                  )}
                </div>
              </div>
              {post.status !== 'published' && (
                <button
                  type="button"
                  onClick={() => void onPublishNow(post.id)}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Send className="w-3 h-3" /> Đăng
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TikTokChannelView({
  settings,
  onSettingsUpdated,
}: {
  settings: AppSettings;
  onSettingsUpdated: (settings: AppSettings, toast?: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<'mock' | 'live'>(settings.tiktokMode);
  const [username, setUsername] = useState(settings.tiktokUsername);
  const [directPost, setDirectPost] = useState(settings.tiktokDirectPost);
  const [accessToken, setAccessToken] = useState('');
  const [clientKey, setClientKey] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [oauthLoading, setOauthLoading] = useState(false);
  const [newOauthToken, setNewOauthToken] = useState<string | null>(null);
  const [newRefreshToken, setNewRefreshToken] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestFacebookResult | null>(null);

  const handleOAuthLogin = async () => {
    setOauthLoading(true);
    setTestResult(null);
    setNewOauthToken(null);
    setNewRefreshToken(null);
    try {
      const api = getDesktopApi();
      const res = await api.tiktok.oauthLogin(clientKey, clientSecret);
      setTestResult({ ok: res.ok, mode: 'live', pageName: username, message: res.message });
      if (res.ok && res.accessToken) {
        setNewOauthToken(res.accessToken);
        if (res.refreshToken) setNewRefreshToken(res.refreshToken);
        setMode('live');
        const fresh = await api.settings.get();
        await onSettingsUpdated(fresh, 'Đã kết nối TikTok OAuth + Refresh Token tự động!');
      }
    } finally {
      setOauthLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const api = getDesktopApi();
      const updated = await api.tiktok.saveConfig({
        tiktokMode: mode,
        tiktokUsername: username,
        tiktokDirectPost: directPost,
        tiktokAccessToken: accessToken.trim() || undefined,
      });
      setAccessToken('');
      await onSettingsUpdated(updated, 'Đã lưu cấu hình kênh TikTok!');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const api = getDesktopApi();
      const res = await api.tiktok.testConnection();
      setTestResult(res);
      const fresh = await api.settings.get();
      await onSettingsUpdated(fresh);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="xl:col-span-7 space-y-4">
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-zinc-950 border border-zinc-700 flex items-center justify-center text-white font-bold text-lg">
                ♪
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">Kết nối Kênh TikTok</h2>
                <p className="text-xs text-zinc-400">
                  TikTok Content Posting API v2 chính thức + Chế độ Test/Mock đăng Video 9:16
                </p>
              </div>
            </div>
            <span
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${
                settings.tiktokConnected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${settings.tiktokConnected ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
              {settings.tiktokConnected ? 'Đã kết nối' : 'Chưa kết nối'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('mock')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                mode === 'mock'
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                  : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5" /> Chế độ Test / Mock
              </div>
              <div className="text-[11px] opacity-80 mt-1">
                Thử luồng tạo Video 9:16 + giọng đọc Hoài My và mô phỏng đăng TikTok ngay.
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMode('live')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                mode === 'live'
                  ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
                  : 'bg-[#1c1f26] border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Chế độ Live (TikTok API)
              </div>
              <div className="text-[11px] opacity-80 mt-1">
                Đẩy thẳng Video 9:16 lên TikTok bằng Content Posting API chính thức.
              </div>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Tên kênh TikTok hiển thị</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="VD: @banhnhalam.banhgionong"
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" /> TikTok Access Token (mã hóa DPAPI)
                </label>
                {settings.hasTiktokToken && (
                  <span className="text-[11px] text-emerald-400 font-mono">
                    Đã lưu: {settings.tiktokTokenPreview}
                  </span>
                )}
              </div>
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder="Dán TikTok OAuth Access Token (quyền video.upload / video.publish)..."
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono"
              />
            </div>

            <label className="flex items-center justify-between p-3 rounded-lg bg-[#1c1f26] border border-zinc-800 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">Đăng thẳng Công khai (Direct Post)</div>
                <div className="text-[11px] text-zinc-500">
                  Tắt = Đẩy vào Hộp thư nháp TikTok (chạy được ngay khi App chưa Audit). Bật = Đăng công khai (cần App đã Audit).
                </div>
              </div>
              <input
                type="checkbox"
                checked={directPost}
                onChange={(e) => setDirectPost(e.target.checked)}
                className="w-4 h-4 accent-rose-500"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Lưu cấu hình TikTok
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="px-4 py-2 rounded-lg bg-[#1e2129] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Kiểm tra kết nối
            </button>
          </div>

          {/* 1-Click OAuth Login Box */}
          <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
            <div className="text-xs font-semibold text-rose-300">
              Đăng nhập TikTok 1-Click (Tự động lấy Access Token qua http://localhost:3456/callback)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={clientKey}
                onChange={(e) => setClientKey(e.target.value)}
                placeholder="Dán Client key từ TikTok Sandbox..."
                className="bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono"
              />
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="Dán Client secret từ TikTok Sandbox..."
                className="bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono"
              />
            </div>
            <button
              type="button"
              disabled={oauthLoading || !clientKey.trim() || !clientSecret.trim()}
              onClick={() => void handleOAuthLogin()}
              className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {oauthLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang chờ bạn bấm Authorize trên trình duyệt...
                </>
              ) : (
                <>Đăng nhập TikTok 1-Click để tự lấy Access Token</>
              )}
            </button>
            {newOauthToken && (
              <div className="space-y-1.5">
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-[11px] text-emerald-200">
                  <span className="truncate font-mono">Access Token: {newOauthToken.slice(0, 22)}...</span>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(newOauthToken)}
                    className="shrink-0 px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 font-semibold"
                  >
                    Copy TIKTOK_ACCESS_TOKEN
                  </button>
                </div>
                {newRefreshToken && (
                  <div className="p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/30 flex items-center justify-between gap-2 text-[11px] text-sky-200">
                    <span className="truncate font-mono">Refresh Token (365 ngày): {newRefreshToken.slice(0, 22)}...</span>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(newRefreshToken)}
                      className="shrink-0 px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 font-semibold"
                    >
                      Copy TIKTOK_REFRESH_TOKEN
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>{testResult.message}</div>
            </div>
          )}
        </div>
      </div>

      <div className="xl:col-span-5 bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-3 text-xs text-zinc-400 h-fit">
        <div className="flex items-center gap-2 text-zinc-200 font-semibold">
          <Info className="w-4 h-4 text-rose-400" /> Hướng dẫn lấy TikTok Access Token (Chế độ Live & Cloud 24/7)
        </div>
        <ol className="list-decimal list-inside space-y-2 leading-relaxed">
          <li>Đăng nhập <strong>developers.tiktok.com</strong> → tạo App mới cho kênh Bánh Nhà Làm.</li>
          <li>Bật sản phẩm <strong>Content Posting API</strong> và thêm quyền <code>video.upload</code>, <code>video.publish</code>, <code>user.info.basic</code>.</li>
          <li>Lấy <strong>Access Token</strong> dán vào ô bên trái (cho App Desktop) và thêm vào GitHub Secret tên <code>TIKTOK_ACCESS_TOKEN</code> (cho Cloud Video Autopilot 24/7 tự đăng lúc 11:00 & 19:00).</li>
        </ol>
      </div>
    </div>
  );
}

export function ComingSoonChannelView({
  platform,
  onGoFacebook,
}: {
  platform: Exclude<SocialPlatform, 'facebook'>;
  onGoFacebook: () => void;
}) {
  const info: Record<Exclude<SocialPlatform, 'facebook'>, { name: string; reach: string; desc: string }> = {
    tiktok: {
      name: 'TikTok',
      reach: '5.640',
      desc: 'Tích hợp TikTok Content Posting API để tự động đăng video ngắn & kịch bản từ AI Agent sẽ ra mắt ở Phase 2.',
    },
    instagram: {
      name: 'Instagram',
      reach: '1.920',
      desc: 'Tích hợp Instagram Graph API (Reels & Carousel) liên kết qua Meta Business Suite sẽ ra mắt ở Phase 2.',
    },
    threads: {
      name: 'Threads',
      reach: '600',
      desc: 'Tích hợp Threads Publishing API để tự động chuyển thể bài viết Facebook thành chuỗi thread ngắn sẽ ra mắt ở Phase 2.',
    },
  };

  const item = info[platform];

  return (
    <div className="bg-[#16181d] border border-zinc-800/80 rounded-2xl p-8 max-w-2xl space-y-4">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-800 text-zinc-300 text-xs font-medium">
        Phase 2 · Sắp ra mắt
      </div>
      <h2 className="text-xl font-bold text-zinc-100">Kênh {item.name}</h2>
      <p className="text-sm text-zinc-400 leading-relaxed">{item.desc}</p>
      <div className="p-4 rounded-xl bg-[#1c1f26] border border-zinc-800 flex items-center justify-between">
        <div>
          <div className="text-xs text-zinc-500">Lượt tiếp cận tham chiếu (dữ liệu mẫu)</div>
          <div className="text-xl font-bold text-zinc-100 mt-0.5">{item.reach}</div>
        </div>
        <button
          type="button"
          onClick={onGoFacebook}
          className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold"
        >
          Chuyển sang kênh Facebook (Đang hoạt động)
        </button>
      </div>
    </div>
  );
}
