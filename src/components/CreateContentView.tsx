import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Film,
  FolderOpen,
  Loader2,
  Send,
  Sparkles,
  ThumbsUp,
  MessageCircle,
  Share2,
  AlertTriangle,
  Save,
} from 'lucide-react';
import type {
  AiAgentDefinition,
  AppSettings,
  ContentFormat,
  CreatePostInput,
  GenerateContentResult,
  GenerateVideoResult,
} from '../../shared/types';
import { getDesktopApi } from '../lib/api';
import { FORMAT_LABELS } from '../lib/format';
import { AgentIcon } from './AgentIcon';

interface CreateContentViewProps {
  agents: AiAgentDefinition[];
  settings: AppSettings;
  initialAgentId?: string | null;
  onPostSaved: (message: string) => Promise<void>;
  onGoSettings: () => void;
}

const BANH_GIO_IMAGES = [
  { label: 'Ảnh 1', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-1.jpg' },
  { label: 'Ảnh 2', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-2.jpg' },
  { label: 'Ảnh 3', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-3.png' },
  { label: 'Ảnh 4', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-4.png' },
  { label: 'Ảnh 5', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-5.png' },
  { label: 'Ảnh 6', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-6.png' },
  { label: 'Ảnh 7', url: 'https://raw.githubusercontent.com/sadec735-ship-it/ai-marketing-pro-desktop/main/cloud-autopilot/images/banh-gio-7.png' },
];

function defaultScheduleDateTime(): string {
  const dt = new Date(Date.now() + 60 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function CreateContentView({
  agents,
  settings,
  initialAgentId,
  onPostSaved,
  onGoSettings,
}: CreateContentViewProps) {
  const [selectedAgentId, setSelectedAgentId] = useState<string>(initialAgentId || 'social-writer');
  const currentAgent = agents.find((a) => a.id === selectedAgentId) ?? agents[0];

  const [format, setFormat] = useState<ContentFormat>(currentAgent?.defaultFormat ?? 'facebook_post');
  const [topic, setTopic] = useState<string>(currentAgent?.samplePrompt ?? '');
  const [tone, setTone] = useState<string>(settings.brandTone);
  const [extraNotes, setExtraNotes] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string>(BANH_GIO_IMAGES[1].url);

  const [generating, setGenerating] = useState(false);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [publishingVideo, setPublishingVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastResult, setLastResult] = useState<GenerateContentResult | null>(null);
  const [videoResult, setVideoResult] = useState<GenerateVideoResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable output fields
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [scheduledAt, setScheduledAt] = useState<string>(defaultScheduleDateTime());

  useEffect(() => {
    if (initialAgentId) {
      const found = agents.find((a) => a.id === initialAgentId);
      if (found) {
        setSelectedAgentId(found.id);
        setFormat(found.defaultFormat);
        setTopic(found.samplePrompt);
      }
    }
  }, [initialAgentId, agents]);

  const handleAgentChange = (agentId: string) => {
    setSelectedAgentId(agentId);
    const found = agents.find((a) => a.id === agentId);
    if (found) {
      setFormat(found.defaultFormat);
      if (!topic.trim()) setTopic(found.samplePrompt);
    }
  };

  const handleGenerate = async () => {
    if (!topic.trim()) {
      setErrorMsg('Vui lòng nhập chủ đề hoặc ý tưởng nội dung.');
      return;
    }
    setErrorMsg(null);
    setGenerating(true);
    try {
      const api = getDesktopApi();
      const res = await api.agents.run({
        agentId: selectedAgentId,
        topic: topic.trim(),
        format,
        tone: tone.trim(),
        extraNotes: extraNotes.trim(),
        platform: 'facebook',
      });
      setLastResult(res);
      setTitle(res.title);
      setBody(res.body);
      setHashtags(res.hashtags);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi gọi Gemini AI');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateVideo = async () => {
    if (!topic.trim()) {
      setErrorMsg('Vui lòng nhập mô tả cảnh quay video Bánh Giò Nóng.');
      return;
    }
    setErrorMsg(null);
    setGeneratingVideo(true);
    try {
      const api = getDesktopApi();
      const res = await api.agents.generateVideo({
        prompt: topic.trim(),
        useRealBanhGioRefs: true,
        aspectRatio: '9:16',
      });
      setVideoResult(res);
      await onPostSaved(`Đã tạo xong video 9:16 (${res.sizeMb} MB): ${res.fileName}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi tạo video AI');
    } finally {
      setGeneratingVideo(false);
    }
  };

  const handlePublishVideoToFacebook = async () => {
    if (!videoResult) return;
    setErrorMsg(null);
    setPublishingVideo(true);
    try {
      const api = getDesktopApi();
      const caption = [body.trim() || topic.trim(), hashtags.trim() || '#BanhGioNong #BanhNhaLam']
        .filter(Boolean)
        .join('\n\n');
      const res = await api.facebook.publishVideo(videoResult.filePath, caption);
      if (!res.ok) {
        setErrorMsg(res.message);
      } else {
        await onPostSaved(res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi đăng video lên Facebook');
    } finally {
      setPublishingVideo(false);
    }
  };

  const handlePublishVideoToTikTok = async () => {
    if (!videoResult) return;
    setErrorMsg(null);
    setPublishingVideo(true);
    try {
      const api = getDesktopApi();
      const caption = [body.trim() || topic.trim(), hashtags.trim() || '#BanhGioNong #BanhNhaLam #TikTokFood']
        .filter(Boolean)
        .join('\n\n');
      const res = await api.tiktok.publishVideo(videoResult.filePath, caption);
      if (!res.ok) {
        setErrorMsg(res.message);
      } else {
        await onPostSaved(res.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi đăng video lên TikTok');
    } finally {
      setPublishingVideo(false);
    }
  };

  const handleSaveAction = async (mode: 'draft' | 'pending_approval' | 'scheduled' | 'publish_now') => {
    if (!title.trim() || !body.trim()) {
      setErrorMsg('Cần có Tiêu đề và Nội dung trước khi lưu hoặc đăng.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const api = getDesktopApi();
      const payload: CreatePostInput = {
        title: title.trim(),
        body: body.trim(),
        hashtags: hashtags.trim(),
        platform: 'facebook',
        format,
        status: mode === 'publish_now' ? 'approved' : mode,
        agentId: currentAgent?.id ?? 'social-writer',
        agentName: currentAgent?.name ?? 'Viết bài mạng xã hội',
        imageUrl: imageUrl.trim() || null,
        scheduledAt: mode === 'scheduled' ? new Date(scheduledAt).toISOString() : null,
      };
      const created = await api.posts.create(payload);

      if (mode === 'publish_now') {
        const pubRes = await api.posts.publishNow(created.id);
        if (!pubRes.ok) {
          setErrorMsg(pubRes.message);
          await onPostSaved(`Đã lưu bài viết nhưng đăng Facebook lỗi: ${pubRes.message}`);
        } else {
          await onPostSaved(pubRes.message);
        }
      } else if (mode === 'scheduled') {
        await onPostSaved(`Đã lên lịch tự động đăng Facebook lúc ${new Date(scheduledAt).toLocaleString('vi-VN')}`);
      } else if (mode === 'pending_approval') {
        await onPostSaved('Đã đẩy nội dung vào hàng đợi Phê duyệt!');
      } else {
        await onPostSaved('Đã lưu bản nháp vào Kho nội dung.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi lưu nội dung');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left: Prompt & AI Configuration */}
      <div className="xl:col-span-5 space-y-4">
        {!settings.hasGeminiApiKey && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200/90 space-y-1.5">
              <p className="font-medium">Chưa nhập Google Gemini API Key</p>
              <p className="text-amber-200/75">
                Bạn vẫn có thể bấm tạo để chạy bản xem trước Demo, hoặc vào mục Cấu hình để nhập API Key chạy Gemini thật.
              </p>
              <button
                type="button"
                onClick={onGoSettings}
                className="px-2.5 py-1 rounded-md bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 font-semibold transition-colors"
              >
                Mở Cấu hình Gemini API Key →
              </button>
            </div>
          </div>
        )}

        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">Thiết lập yêu cầu AI</h2>
            <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
              {settings.geminiModel}
            </span>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Chọn AI Agent chuyên trách</label>
            <select
              value={selectedAgentId}
              onChange={(e) => handleAgentChange(e.target.value)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} — {a.shortDesc}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Định dạng nội dung</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ContentFormat)}
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
              >
                {(Object.keys(FORMAT_LABELS) as ContentFormat[]).map((k) => (
                  <option key={k} value={k}>
                    {FORMAT_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Giọng điệu (Tone)</label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="VD: Ấm áp, bắt trend, chuyên nghiệp..."
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-zinc-400">Chủ đề / Sản phẩm / Ý tưởng chính</label>
              {currentAgent && (
                <button
                  type="button"
                  onClick={() => setTopic(currentAgent.samplePrompt)}
                  className="text-[11px] text-emerald-400 hover:underline"
                >
                  Dùng gợi ý mẫu
                </button>
              )}
            </div>
            <textarea
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="VD: Viết bài giới thiệu Bánh Giò Nóng gói lá chuối tươi nhân thịt băm nấm mèo 2 trứng cút, giao nóng tận nơi..."
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Ghi chú bổ sung (Giá, CTA, thời gian ưu đãi...)</label>
            <input
              type="text"
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="VD: Giá 165K/hộp, CTA: Inbox hoặc gọi 0909..."
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs text-zinc-400">Ảnh Bánh Giò Nóng đính kèm</label>
              <div className="flex items-center gap-1.5">
                {BANH_GIO_IMAGES.map((img, i) => (
                  <button
                    key={img.url}
                    type="button"
                    onClick={() => setImageUrl(img.url)}
                    className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                      imageUrl === img.url
                        ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                        : 'bg-zinc-800/80 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Ảnh thật {i + 1}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={generating || generatingVideo}
              onClick={() => void handleGenerate()}
              className="w-full py-2.5 px-4 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Đang gọi Gemini AI viết kịch bản...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> Sinh nội dung / kịch bản bằng Gemini AI
                </>
              )}
            </button>

            <button
              type="button"
              disabled={generating || generatingVideo}
              onClick={() => void handleGenerateVideo()}
              className="w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-rose-500/20 to-violet-500/20 hover:from-rose-500/30 hover:to-violet-500/30 border border-rose-500/30 text-rose-200 font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {generatingVideo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Đang render Video 9:16 bằng Gemini Omni (mất ~1-2 phút)...
                </>
              ) : (
                <>
                  <Film className="w-4 h-4" /> Tạo Video AI 9:16 (.mp4 — TikTok & Facebook Reels)
                </>
              )}
            </button>
          </div>

          {videoResult && (
            <div className="p-3.5 rounded-xl bg-[#1c1f26] border border-emerald-500/30 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-300">Video 9:16 đã sẵn sàng!</span>
                <span className="text-[11px] text-zinc-400">
                  {videoResult.sizeMb} MB · {videoResult.modelUsed}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400 truncate font-mono" title={videoResult.filePath}>
                {videoResult.filePath}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void getDesktopApi().system.revealFile(videoResult.filePath)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Mở thư mục (.mp4 cho TikTok)
                </button>
                <button
                  type="button"
                  disabled={publishingVideo}
                  onClick={() => void handlePublishVideoToFacebook()}
                  className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {publishingVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Đăng Facebook
                </button>
                <button
                  type="button"
                  disabled={publishingVideo}
                  onClick={() => void handlePublishVideoToTikTok()}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {publishingVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Đăng TikTok ({settings.tiktokMode === 'live' ? 'Live' : 'Mock'})
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Editor & Facebook Preview + Publish Actions */}
      <div className="xl:col-span-7 space-y-4">
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {currentAgent && <AgentIcon name={currentAgent.icon} className="w-4 h-4 text-emerald-400" />}
              <h2 className="text-sm font-semibold text-zinc-100">Biên tập & Xem trước bài Facebook</h2>
            </div>
            {lastResult && (
              <span className="text-[11px] text-zinc-400">
                {lastResult.modelUsed} · {(lastResult.latencyMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Tiêu đề quản lý nội bộ</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Tiêu đề bài viết sẽ tự sinh sau khi bấm nút AI..."
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Nội dung kịch bản / bài đăng Facebook</label>
              <textarea
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Nội dung chi tiết sẽ hiển thị tại đây. Bạn có thể chỉnh sửa trực tiếp trước khi duyệt hoặc đăng..."
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2.5 text-xs text-zinc-100 leading-relaxed focus:outline-none focus:border-zinc-600"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Hashtags</label>
              <input
                type="text"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                placeholder="#BanhNhaLam #FacebookMarketing"
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-sky-300 focus:outline-none focus:border-zinc-600"
              />
            </div>
          </div>

          {/* Schedule picker + Action bar */}
          <div className="pt-3 border-t border-zinc-800/80 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs text-zinc-400 flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-violet-400" /> Hẹn giờ tự động đăng:
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAction('draft')}
                className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> Lưu nháp
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAction('pending_approval')}
                className="px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Đẩy vào Phê duyệt
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAction('scheduled')}
                className="px-3 py-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/30 text-violet-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <CalendarClock className="w-3.5 h-3.5" /> Lên lịch tự động đăng
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAction('publish_now')}
                className="ml-auto px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Đăng ngay Facebook ({settings.facebookMode === 'live' ? 'Live' : 'Mock'})
              </button>
            </div>
          </div>
        </div>

        {/* Live Facebook Feed Preview Card */}
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold mb-3">
            Xem trước hiển thị trên Facebook Fanpage
          </div>
          <div className="bg-[#1e2027] border border-zinc-800 rounded-xl overflow-hidden max-w-lg">
            <div className="p-3 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-400 to-amber-400 flex items-center justify-center text-base">
                🧁
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  {settings.facebookPageName || settings.brandName}
                </div>
                <div className="text-[11px] text-zinc-400">Vừa xong · Công khai 🌐</div>
              </div>
            </div>
            <div className="px-3 pb-3 text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
              {body || 'Nội dung bài đăng Facebook của bạn sẽ hiển thị trực quan ở đây...'}
              {hashtags && <div className="text-sky-400 mt-2">{hashtags}</div>}
            </div>
            {imageUrl && (
              <img
                src={imageUrl}
                alt="Preview"
                className="w-full max-h-56 object-cover bg-zinc-900 border-t border-zinc-800"
              />
            )}
            <div className="px-4 py-2.5 border-t border-zinc-800 flex items-center justify-between text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5"><ThumbsUp className="w-3.5 h-3.5" /> Thích</span>
              <span className="inline-flex items-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" /> Bình luận</span>
              <span className="inline-flex items-center gap-1.5"><Share2 className="w-3.5 h-3.5" /> Chia sẻ</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
