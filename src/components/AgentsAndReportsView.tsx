import React, { useState } from 'react';
import { ArrowRight, Sparkles, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AiAgentDefinition, ContentPost, DashboardOverview } from '../../shared/types';
import { formatNumber } from '../lib/format';
import { AgentIcon } from './AgentIcon';

export function AgentsView({
  agents,
  onSelectAgent,
}: {
  agents: AiAgentDefinition[];
  onSelectAgent: (agentId: string) => void;
}) {
  const [cat, setCat] = useState<'all' | AiAgentDefinition['category']>('all');

  const categories: Array<{ id: 'all' | AiAgentDefinition['category']; label: string }> = [
    { id: 'all', label: 'Tất cả (12)' },
    { id: 'strategy', label: 'Chiến lược' },
    { id: 'creation', label: 'Sáng tạo nội dung' },
    { id: 'distribution', label: 'Phân phối & Tương tác' },
    { id: 'analytics', label: 'Phân tích & Báo cáo' },
  ];

  const list = cat === 'all' ? agents : agents.filter((a) => a.category === cat);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              cat === c.id
                ? 'bg-zinc-100 text-zinc-950'
                : 'bg-[#16181d] border border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {list.map((agent) => (
          <div
            key={agent.id}
            className="bg-[#16181d] border border-zinc-800/80 hover:border-zinc-700 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 rounded-lg bg-[#20232b] border border-zinc-800 flex items-center justify-center text-zinc-200">
                  <AgentIcon name={agent.icon} className="w-4 h-4" />
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> Sẵn sàng
                </span>
              </div>
              <h3 className="text-sm font-semibold text-zinc-100 mt-3">{agent.name}</h3>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{agent.shortDesc}</p>
            </div>

            <button
              type="button"
              onClick={() => onSelectAgent(agent.id)}
              className="w-full py-2 px-3 rounded-lg bg-[#1e2129] hover:bg-zinc-100 text-zinc-200 hover:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" /> Chạy Agent ngay <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportsView({
  overview,
  posts,
}: {
  overview: DashboardOverview;
  posts: ContentPost[];
}) {
  const published = posts
    .filter((p) => p.status === 'published' && p.publishMode !== 'mock')
    .sort((a, b) => b.engagement - a.engagement || b.reach - a.reach);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
          <div className="text-xs text-zinc-400">
            Tổng lượt tiếp cận ({overview.reachSeries.length === 1 ? 'Hôm nay' : `${overview.reachSeries.length} ngày`})
          </div>
          <div className="text-2xl font-bold text-zinc-100 mt-1">
            {formatNumber(overview.kpis.totalReach.value)}
          </div>
          <div className="text-xs text-zinc-400 mt-1 inline-flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> {overview.kpis.totalReach.delta}
          </div>
        </div>
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
          <div className="text-xs text-zinc-400">Tổng lượt tương tác thật</div>
          <div className="text-2xl font-bold text-zinc-100 mt-1">
            {formatNumber(overview.kpis.totalEngagement.value)}
          </div>
          <div className="text-xs text-zinc-400 mt-1 inline-flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> {overview.kpis.totalEngagement.delta}
          </div>
        </div>
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
          <div className="text-xs text-zinc-400">
            {overview.kpis.totalReach.value > 0 ? 'Tỷ lệ tương tác trung bình' : 'Người theo dõi Fanpage'}
          </div>
          <div className="text-2xl font-bold text-zinc-100 mt-1">
            {overview.kpis.totalReach.value > 0
              ? `${((overview.kpis.totalEngagement.value / overview.kpis.totalReach.value) * 100).toFixed(1)}%`
              : formatNumber(overview.fbFollowers ?? 0)}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            {overview.kpis.totalReach.value > 0 ? 'Tính trên bài đăng Facebook' : 'Dữ liệu thật từ Facebook Graph API'}
          </div>
        </div>
      </div>

      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-zinc-100 mb-3">Tăng trưởng tiếp cận & tương tác theo ngày</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={overview.reachSeries}>
              <CartesianGrid stroke="#23262f" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#181a20',
                  borderColor: '#2e323d',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="reach" name="Lượt tiếp cận" fill="#e4e4e7" radius={[6, 6, 0, 0]} />
              <Bar dataKey="engagement" name="Lượt tương tác" fill="#34d399" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-zinc-100 mb-3">
          Bài đăng Facebook thật ({published.length})
        </h2>
        {published.length === 0 ? (
          <div className="text-center py-8 text-xs text-zinc-400">
            Chưa có bài đăng nào được đồng bộ. Hãy bấm nút <strong className="text-zinc-200">"Đồng bộ thật"</strong> ở góc trên để tải dữ liệu từ Fanpage.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Tiêu đề</th>
                  <th className="py-2 px-3 font-medium">Nguồn</th>
                  <th className="py-2 px-3 font-medium text-right">Tiếp cận</th>
                  <th className="py-2 px-3 font-medium text-right">Tương tác</th>
                  <th className="py-2 pl-3 font-medium text-right">Bình luận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {published.map((p) => (
                  <tr key={p.id} className="hover:bg-[#1c1f26]">
                    <td className="py-2.5 pr-3 text-zinc-200 font-medium max-w-md truncate">{p.title}</td>
                    <td className="py-2.5 px-3 text-zinc-400">{p.agentName}</td>
                    <td className="py-2.5 px-3 text-right text-zinc-200">{formatNumber(p.reach)}</td>
                    <td className="py-2.5 px-3 text-right text-emerald-400">{formatNumber(p.engagement)}</td>
                    <td className="py-2.5 pl-3 text-right text-zinc-200">{formatNumber(p.commentsCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
