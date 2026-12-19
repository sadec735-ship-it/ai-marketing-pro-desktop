import type { ContentFormat, PostStatus } from '../../shared/types';

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffMin = Math.max(0, Math.floor(diffMs / 60_000));
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return new Date(isoString).toLocaleDateString('vi-VN');
}

export function formatDateTime(isoString?: string | null): string {
  if (!isoString) return 'Chưa đặt lịch';
  return new Date(isoString).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STATUS_META: Record<PostStatus, { label: string; badgeClass: string }> = {
  draft: {
    label: 'Bản nháp',
    badgeClass: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
  pending_approval: {
    label: 'Chờ duyệt',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  approved: {
    label: 'Đã duyệt',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  scheduled: {
    label: 'Đã lên lịch',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  published: {
    label: 'Đã đăng',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  rejected: {
    label: 'Từ chối',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  failed: {
    label: 'Lỗi đăng bài',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
};

export const FORMAT_LABELS: Record<ContentFormat, string> = {
  facebook_post: 'Bài đăng Facebook',
  video_script: 'Kịch bản Reels / Video ngắn',
  promo_post: 'Bài khuyến mãi / Ưu đãi',
  storytelling: 'Bài kể chuyện (Storytelling)',
  caption_short: 'Caption ngắn bắt trend',
  comment_reply: 'Mẫu phản hồi bình luận',
};
