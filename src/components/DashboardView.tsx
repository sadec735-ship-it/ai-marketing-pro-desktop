import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  FileText,
  Heart,
  MessageSquare,
  Send,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AiAgentDefinition, DashboardOverview, SocialPlatform } from '../../shared/types';
import { formatNumber, formatRelativeTime } from '../lib/format';
import { AgentIcon } from './AgentIcon';
import type { NavTabId } from './Sidebar';

interface DashboardViewProps {
  overview: DashboardOverview;
  agents: AiAgentDefinition[];
  onNavigate: (tab: NavTabId) => void;
  onSelectAgent: (agentId: string) => void;
  onApprovePost: (id: string) => Promise<void>;
  onRejectPost: (id: string) => Promise<void>;
  busyPostId: string | null;
}

const PLATFORM_STYLES: Record<SocialPlatform, { badgeBg: string; glyph: string }> = {
  facebook: { badgeBg: 'bg-[#1877F2]', glyph: 'f' },
  tiktok: { badgeBg: 'bg-zinc-950 border border-zinc-700', glyph: '♪' },
  instagram: { badgeBg: 'bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600', glyph: '◎' },
  threads: { badgeBg: 'bg-zinc-900 border border-zinc-700', glyph: '@' },
};

export function DashboardView({
  overview,
  agents,
  onNavigate,
  onSelectAgent,
  onApprovePost,
  onRejectPost,
  busyPostId,
}: DashboardViewProps) {
  const kpiCards = [
    { label: 'Nội dung đã tạo', ...overview.kpis.contentCreated, icon: FileText },
    { label: 'Bài đã đăng', ...overview.kpis.postsPublished, icon: Send },
    { label: 'Lượt tiếp cận', ...overview.kpis.totalReach, icon: Users },
    { label: 'Lượt tương tác', ...overview.kpis.totalEngagement, icon: Heart },
    { label: 'Bình luận / Tin nhắn', ...overview.kpis.commentsMessages, icon: MessageSquare },
    { label: 'Đơn hàng (dự kiến)', ...overview.kpis.estimatedOrders, icon: ShoppingCart },
  ];

  const getActivityIcon = (category: string) => {
    switch (category) {
      case 'ai':
        return <Sparkles className="w-3.5 h-3.5 text-zinc-300" />;
      case 'facebook':
        return <Send className="w-3.5 h-3.5 text-zinc-300" />;
      case 'schedule':
        return <CalendarDays className="w-3.5 h-3.5 text-zinc-300" />;
      default:
        return <MessageSquare className="w-3.5 h-3.5 text-zinc-300" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Row 1: 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5 flex items-start gap-3 hover:border-zinc-700/80 transition-colors"
            >
              <div className="w-9 h-9 rounded-lg bg-[#20232b] border border-zinc-800 flex items-center justify-center shrink-0 text-zinc-300">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-400 truncate">{kpi.label}</div>
                <div className="text-xl font-bold text-zinc-100 leading-tight mt-0.5">
                  {formatNumber(kpi.value)}
                </div>
                <div className="text-[11px] font-medium text-zinc-400 mt-0.5 flex items-center gap-1 truncate">
                  <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="truncate">{kpi.delta}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main 2-column grid matching mockup */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 8 columns */}
        <div className="xl:col-span-8 space-y-4">
          {/* Kênh mạng xã hội */}
          <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-zinc-100">Kênh mạng xã hội</h2>
              <button
                type="button"
                onClick={() => onNavigate('channel-facebook')}
                className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1"
              >
                Cấu hình Facebook <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {overview.channels.map((ch) => {
                const st = PLATFORM_STYLES[ch.platform];
                const tabId = `channel-${ch.platform}` as NavTabId;
                return (
                  <button
                    key={ch.platform}
                    type="button"
                    onClick={() => onNavigate(tabId)}
                    className="text-left bg-[#1c1f26] hover:bg-[#22262f] border border-zinc-800/90 rounded-xl p-3.5 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-9 h-9 rounded-full ${st.badgeBg} flex items-center justify-center text-white font-bold text-sm shrink-0`}
                      >
                        {st.glyph}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-zinc-100 truncate">{ch.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ch.connected ? 'bg-emerald-400' : 'bg-zinc-500'
                            }`}
                          />
                          <span className={ch.connected ? 'text-emerald-400' : 'text-zinc-500'}>
                            {ch.connected ? 'Đã kết nối' : 'Chưa kết nối'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-end justify-between gap-2">
                      <div>
                        <div className="text-lg font-bold text-zinc-100 leading-none">
                          {formatNumber(ch.reach)}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-1">
                          {ch.metricLabel || 'Lượt tiếp cận'}
                        </div>
                      </div>
                      {/* Mini bar sparkline */}
                      <div className="flex items-end gap-0.5 h-7">
                        {ch.sparkline.map((v, idx) => (
                          <span
                            key={idx}
                            style={{ height: v > 0 ? `${Math.max(20, v)}%` : '12%' }}
                            className={`w-1 rounded-sm ${v > 0 ? 'bg-emerald-400/75' : 'bg-zinc-700/50'}`}
                          />
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 12 AI Agents đang sẵn sàng */}
          <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-zinc-100">
                {agents.length} AI Agents đang sẵn sàng
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1"
              >
                Xem tất cả <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {agents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgent(agent.id)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#1c1f26] hover:bg-[#232730] border border-zinc-800/90 hover:border-zinc-700 text-left transition-colors group"
                  title={agent.shortDesc}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <AgentIcon
                      name={agent.icon}
                      className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-100 shrink-0"
                    />
                    <span className="text-xs text-zinc-200 truncate">{agent.name}</span>
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 shadow-sm shadow-emerald-400/50" />
                </button>
              ))}
            </div>
          </section>

          {/* Hiệu quả nội dung */}
          <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-zinc-100">Hiệu quả nội dung</h2>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1"
              >
                Chi tiết báo cáo <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-8 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={overview.reachSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#23262f" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#71717a', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatNumber(Number(v))}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#181a20',
                        borderColor: '#2e323d',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#f4f4f5',
                      }}
                      formatter={(val, name) => [
                        formatNumber(Number(val)),
                        name === 'reach' ? 'Lượt tiếp cận' : 'Lượt tương tác',
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="reach"
                      name="reach"
                      stroke="#e4e4e7"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#f4f4f5', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#f4f4f5' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="engagement"
                      name="engagement"
                      stroke="#34d399"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#34d399', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#34d399' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="md:col-span-4 bg-[#1c1f26] border border-zinc-800/90 rounded-xl p-4 space-y-2">
                <div>
                  <div className="text-xs text-zinc-400">
                    {overview.kpis.totalReach.value > 0 ? 'Tổng lượt tiếp cận' : 'Tổng lượt tương tác thật'}
                  </div>
                  <div className="text-2xl font-bold text-zinc-100 mt-1">
                    {formatNumber(
                      overview.kpis.totalReach.value > 0
                        ? overview.kpis.totalReach.value
                        : overview.kpis.totalEngagement.value
                    )}
                  </div>
                </div>
                <div className="text-[11px] text-zinc-400 space-y-1 pt-1 border-t border-zinc-800">
                  {overview.fbFollowers !== null && overview.fbFollowers !== undefined && (
                    <div className="flex items-center justify-between">
                      <span>Người theo dõi Page</span>
                      <span className="font-semibold text-zinc-200">{formatNumber(overview.fbFollowers)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span>Đồng bộ lần cuối</span>
                    <span className="text-emerald-400">
                      {overview.lastSyncedAt ? formatRelativeTime(overview.lastSyncedAt) : 'Chưa đồng bộ'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right 4 columns */}
        <div className="xl:col-span-4 space-y-4">
          {/* Hoạt động gần đây */}
          <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-zinc-100">Hoạt động gần đây</h2>
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1"
              >
                Xem tất cả <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-2.5">
              {overview.recentActivities.slice(0, 4).map((act) => (
                <div
                  key={act.id}
                  className="flex items-start gap-3 p-2.5 rounded-lg bg-[#1c1f26] border border-zinc-800/70"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#252831] flex items-center justify-center shrink-0 mt-0.5">
                    {getActivityIcon(act.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-zinc-200 leading-snug truncate">
                      {act.action}
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      {formatRelativeTime(act.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Phê duyệt nội dung */}
          <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">Phê duyệt nội dung</h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                  {overview.pendingApprovals.length} chờ duyệt
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="text-xs text-zinc-400 hover:text-zinc-200 inline-flex items-center gap-1"
              >
                Xem tất cả <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {overview.pendingApprovals.length === 0 ? (
              <div className="text-center py-8 px-4 rounded-xl bg-[#1c1f26] border border-dashed border-zinc-800">
                <p className="text-xs text-zinc-400">Không có nội dung nào đang chờ phê duyệt.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('create')}
                  className="mt-3 px-3 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white transition-colors"
                >
                  + Tạo nội dung bằng AI
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {overview.pendingApprovals.slice(0, 4).map((post) => {
                  const isBusy = busyPostId === post.id;
                  return (
                    <div
                      key={post.id}
                      className="p-2.5 rounded-xl bg-[#1c1f26] border border-zinc-800/80 flex items-center gap-3"
                    >
                      {post.imageUrl ? (
                        <img
                          src={post.imageUrl}
                          alt={post.title}
                          className="w-11 h-11 rounded-lg object-cover shrink-0 bg-zinc-800"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0 text-zinc-400">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-zinc-100 line-clamp-1" title={post.title}>
                          {post.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                          Tạo bởi: AI Agent · {formatRelativeTime(post.createdAt)}
                        </div>
                        <div className="flex items-center gap-1.5 mt-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onApprovePost(post.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-[11px] font-semibold transition-colors disabled:opacity-50"
                          >
                            <Check className="w-3 h-3" /> Duyệt
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onRejectPost(post.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] font-medium transition-colors disabled:opacity-50"
                          >
                            <X className="w-3 h-3" /> Từ chối
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
