import React from 'react';
import { CalendarClock, CheckCircle2, Clock, Play, Pause, Send, Plus } from 'lucide-react';
import type { AppSettings, ContentPost } from '../../shared/types';
import { formatDateTime } from '../lib/format';

interface ScheduleViewProps {
  posts: ContentPost[];
  settings: AppSettings;
  busyPostId: string | null;
  onToggleScheduler: (enabled: boolean) => Promise<void>;
  onPublishNow: (id: string) => Promise<void>;
  onCreateNew: () => void;
}

export function ScheduleView({
  posts,
  settings,
  busyPostId,
  onToggleScheduler,
  onPublishNow,
  onCreateNew,
}: ScheduleViewProps) {
  const scheduledPosts = posts
    .filter((p) => p.status === 'scheduled')
    .sort((a, b) => new Date(a.scheduledAt || 0).getTime() - new Date(b.scheduledAt || 0).getTime());

  const publishedPosts = posts
    .filter((p) => p.status === 'published')
    .sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime());

  return (
    <div className="space-y-4">
      {/* Scheduler Status Banner */}
      <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              settings.schedulerEnabled
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
            }`}
          >
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-zinc-100">
              Bộ lập lịch tự động đăng Facebook (Auto-Post Scheduler)
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">
              Quét mỗi 30 giây trong tiến trình nền Electron · Chế độ hiện tại:{' '}
              <span className="text-zinc-200 font-medium uppercase">{settings.facebookMode}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onToggleScheduler(!settings.schedulerEnabled)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              settings.schedulerEnabled
                ? 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300'
                : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-emerald-300'
            }`}
          >
            {settings.schedulerEnabled ? (
              <>
                <Pause className="w-3.5 h-3.5" /> Tạm dừng lập lịch
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" /> Bật tự động đăng
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-3.5 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Lên lịch bài mới
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Upcoming Queue */}
        <section className="lg:col-span-7 bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">
              Hàng đợi sắp đăng ({scheduledPosts.length})
            </h2>
            <span className="text-[11px] text-zinc-500">Tự động đăng khi đến giờ hẹn</span>
          </div>

          {scheduledPosts.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#1c1f26] border border-dashed border-zinc-800 text-center text-xs text-zinc-400">
              Hiện chưa có bài nào đang chờ trong lịch đăng tự động.
            </div>
          ) : (
            <div className="space-y-2.5">
              {scheduledPosts.map((post) => (
                <div
                  key={post.id}
                  className="p-3.5 rounded-xl bg-[#1c1f26] border border-zinc-800/90 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] text-violet-300 font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatDateTime(post.scheduledAt)}</span>
                      <span className="text-zinc-600">•</span>
                      <span className="text-sky-400">Facebook</span>
                    </div>
                    <div className="text-xs font-semibold text-zinc-100 mt-1 truncate">{post.title}</div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">{post.body}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busyPostId === post.id}
                    onClick={() => void onPublishNow(post.id)}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3 h-3" /> Đăng ngay
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recently Published */}
        <section className="lg:col-span-5 bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-100">
            Lịch sử đã đăng gần đây ({publishedPosts.length})
          </h2>
          <div className="space-y-2.5">
            {publishedPosts.slice(0, 6).map((post) => (
              <div
                key={post.id}
                className="p-3 rounded-xl bg-[#1c1f26] border border-zinc-800/80 flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-100 truncate">{post.title}</div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {formatDateTime(post.publishedAt)} · Mode:{' '}
                    <span className="uppercase text-zinc-300">{post.publishMode || 'mock'}</span>
                  </div>
                  {post.externalPostId && (
                    <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
                      ID: {post.externalPostId}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
