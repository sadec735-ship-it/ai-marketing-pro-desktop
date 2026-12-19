import React, { useState } from 'react';
import {
  CalendarClock,
  Check,
  FileText,
  Loader2,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { ContentPost, PostStatus } from '../../shared/types';
import { FORMAT_LABELS, STATUS_META, formatDateTime, formatNumber } from '../lib/format';

interface ContentLibraryViewProps {
  posts: ContentPost[];
  busyPostId: string | null;
  onCreateNew: () => void;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
  onPublishNow: (id: string) => Promise<void>;
  onSchedule: (id: string, scheduledAt: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const FILTER_TABS: Array<{ id: PostStatus | 'all'; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending_approval', label: 'Chờ duyệt' },
  { id: 'approved', label: 'Đã duyệt' },
  { id: 'scheduled', label: 'Đã lên lịch' },
  { id: 'published', label: 'Đã đăng' },
  { id: 'draft', label: 'Bản nháp' },
  { id: 'rejected', label: 'Từ chối' },
];

export function ContentLibraryView({
  posts,
  busyPostId,
  onCreateNew,
  onApprove,
  onReject,
  onPublishNow,
  onSchedule,
  onDelete,
}: ContentLibraryViewProps) {
  const [statusFilter, setStatusFilter] = useState<PostStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedPost, setSelectedPost] = useState<ContentPost | null>(null);
  const [scheduleInput, setScheduleInput] = useState(() => {
    const dt = new Date(Date.now() + 60 * 60_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  });

  const filtered = posts.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.hashtags.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const count =
              tab.id === 'all' ? posts.length : posts.filter((p) => p.status === tab.id).length;
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-[#16181d] border border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label} <span className="opacity-70 ml-1">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tiêu đề, nội dung..."
              className="bg-[#16181d] border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-100 w-56 focus:outline-none focus:border-zinc-600"
            />
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-3.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Tạo nội dung AI
          </button>
        </div>
      </div>

      {/* Posts Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#16181d] border border-dashed border-zinc-800 rounded-xl p-12 text-center">
          <FileText className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
          <p className="text-sm text-zinc-300 font-medium">Chưa có bài viết nào phù hợp bộ lọc</p>
          <p className="text-xs text-zinc-500 mt-1">Hãy dùng AI Studio để tự động viết kịch bản và bài đăng Facebook.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map((post) => {
            const meta = STATUS_META[post.status];
            const isBusy = busyPostId === post.id;
            return (
              <div
                key={post.id}
                className="bg-[#16181d] border border-zinc-800/80 hover:border-zinc-700/80 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-start gap-3">
                  {post.imageUrl ? (
                    <img
                      src={post.imageUrl}
                      alt={post.title}
                      className="w-16 h-16 rounded-lg object-cover shrink-0 bg-zinc-800"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-[#1e2129] border border-zinc-800 flex items-center justify-center shrink-0 text-zinc-500">
                      <FileText className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800/90 text-zinc-400">
                        {FORMAT_LABELS[post.format]}
                      </span>
                      {post.publishMode && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 uppercase">
                          {post.publishMode}
                        </span>
                      )}
                    </div>
                    <h3
                      onClick={() => setSelectedPost(post)}
                      className="text-sm font-semibold text-zinc-100 mt-1.5 cursor-pointer hover:text-emerald-300 line-clamp-1"
                    >
                      {post.title}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1 line-clamp-2 whitespace-pre-line">
                      {post.body}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-zinc-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <div>
                    Agent: <span className="text-zinc-300">{post.agentName}</span>
                    {post.scheduledAt && post.status === 'scheduled' && (
                      <span className="ml-2 text-violet-300">• Hẹn: {formatDateTime(post.scheduledAt)}</span>
                    )}
                    {post.status === 'published' && (
                      <span className="ml-2 text-emerald-400">
                        • Tiếp cận: {formatNumber(post.reach)} · Tương tác: {formatNumber(post.engagement)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {post.status === 'pending_approval' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onApprove(post.id)}
                          className="px-2.5 py-1 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3 h-3" /> Duyệt
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onReject(post.id)}
                          className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 inline-flex items-center gap-1"
                        >
                          <X className="w-3 h-3" /> Từ chối
                        </button>
                      </>
                    )}

                    {post.status !== 'published' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onPublishNow(post.id)}
                        className="px-2.5 py-1 rounded-md bg-[#1877F2]/20 hover:bg-[#1877F2]/30 border border-[#1877F2]/40 text-sky-300 font-medium inline-flex items-center gap-1"
                      >
                        {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                        Đăng ngay
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedPost(post)}
                      className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                    >
                      Chi tiết
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onDelete(post.id)}
                      className="p-1.5 rounded-md bg-zinc-800/80 hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300"
                      title="Xóa bài viết"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail & Quick Schedule Modal */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="bg-[#16181d] border border-zinc-700 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_META[selectedPost.status].badgeClass}`}>
                  {STATUS_META[selectedPost.status].label}
                </span>
                <h3 className="text-base font-bold text-zinc-100 mt-2">{selectedPost.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedPost.imageUrl && (
              <img
                src={selectedPost.imageUrl}
                alt={selectedPost.title}
                className="w-full max-h-60 object-cover rounded-xl bg-zinc-900"
              />
            )}

            <div className="p-3.5 rounded-xl bg-[#1c1f26] border border-zinc-800 text-xs text-zinc-200 whitespace-pre-wrap leading-relaxed">
              {selectedPost.body}
              {selectedPost.hashtags && <div className="text-sky-400 mt-3">{selectedPost.hashtags}</div>}
            </div>

            {selectedPost.externalPostId && (
              <div className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
                Đã đăng lên Facebook ({selectedPost.publishMode?.toUpperCase()}) · ID: <code>{selectedPost.externalPostId}</code>
              </div>
            )}

            {selectedPost.status !== 'published' && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800">
                <input
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  className="bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-100"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSchedule(selectedPost.id, new Date(scheduleInput).toISOString());
                    setSelectedPost(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-200 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <CalendarClock className="w-3.5 h-3.5" /> Lên lịch tự động
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onPublishNow(selectedPost.id);
                    setSelectedPost(null);
                  }}
                  className="ml-auto px-3.5 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" /> Đăng ngay Facebook
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
