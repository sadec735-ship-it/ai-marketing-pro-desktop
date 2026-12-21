import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CreditCard,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Loader2,
  MapPin,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type { AdsDatePreset, AdsOverviewResult } from '../../shared/types';
import { getDesktopApi } from '../lib/api';
import { formatNumber } from '../lib/format';

const OBJECTIVE_LABELS: Record<string, string> = {
  OUTCOME_ENGAGEMENT: 'Tương tác / Tin nhắn',
  OUTCOME_TRAFFIC: 'Lưu lượng truy cập Web',
  OUTCOME_AWARENESS: 'Mức độ nhận biết',
  OUTCOME_SALES: 'Doanh số',
  OUTCOME_LEADS: 'Khách hàng tiềm năng',
  MESSAGES: 'Tin nhắn',
  POST_ENGAGEMENT: 'Tương tác bài viết',
};

function formatVnd(n: number): string {
  return `${formatNumber(n)} đ`;
}

export function AdsManagerView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [datePreset, setDatePreset] = useState<AdsDatePreset>('last_7d');
  const [overview, setOverview] = useState<AdsOverviewResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter & Search
  const [statusFilter, setStatusFilter] = useState<'all' | 'ACTIVE' | 'PAUSED'>('all');
  const [search, setSearch] = useState('');
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);

  // Token / Account config panel
  const [showConfig, setShowConfig] = useState(false);
  const [adAccountId, setAdAccountId] = useState('161933407599246');
  const [tokenInput, setTokenInput] = useState('');
  const [tokenPreview, setTokenPreview] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Create Full 3-Level Ad modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newGoal, setNewGoal] = useState<'messages' | 'awareness'>('messages');
  const [newName, setNewName] = useState('Bánh Giò Nóng Sa Đéc - Tin Nhắn');
  const [newBudget, setNewBudget] = useState(30000);
  const [newRadiusKm, setNewRadiusKm] = useState(7);
  const [newAgeMin, setNewAgeMin] = useState(18);
  const [newAgeMax, setNewAgeMax] = useState(55);
  const [newStatus, setNewStatus] = useState<'PAUSED' | 'ACTIVE'>('PAUSED');
  const [newPrimaryText, setNewPrimaryText] = useState(
    '🥟 BÁNH GIÒ NÓNG 2 TRỨNG CÚT — NÓNG HỔI MỖI CHIỀU TẠI CHỢ SA ĐÉC!\n\n✨ Vỏ bánh mềm mịn thơm mùi lá chuối tươi, nhân thịt bằm mộc nhĩ đậm đà kèm 2 trứng cút béo bùi.\n💰 Bánh Giò Mặn 2 Trứng Cút: 20.000đ | Bánh Giò Chay: 15.000đ\n🚚 Đặt từ 5 bánh FREESHIP nội ô Sa Đéc!\n\n📍 Đối diện bánh mì Hồng Ngọc (Chợ Sa Đéc) · 14h–18h30 (trừ CN)\n📞 Zalo/Hotline: 0765361431 · Đặt nhanh: https://banhgionhalam.com\n👉 Bấm "Gửi tin nhắn" bên dưới để bếp giữ bánh nóng giao ngay nhé!'
  );
  const [newHeadline, setNewHeadline] = useState('Bánh Giò Nóng 2 Trứng Cút - Giao Nóng Sa Đéc');
  const [newImagePath, setNewImagePath] = useState<string | undefined>(undefined);
  const [newImageName, setNewImageName] = useState<string>('');
  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [creating, setCreating] = useState(false);

  // AI Advice
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAdvice, setAiAdvice] = useState<string | null>(null);

  const loadData = useCallback(
    async (preset: AdsDatePreset, showToastOnDone = false) => {
      setRefreshing(true);
      try {
        const api = getDesktopApi();
        const [cfg, ov] = await Promise.all([api.ads.getConfig(), api.ads.getOverview(preset)]);
        setAdAccountId(cfg.adAccountId);
        setTokenPreview(cfg.tokenPreview);
        setOverview(ov);
        if (!cfg.hasToken) {
          setShowConfig(true);
        }
        if (showToastOnDone) {
          onNotify(ov.message);
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Lỗi tải dữ liệu Facebook Ads.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadData(datePreset, false);
  }, [datePreset, loadData]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const api = getDesktopApi();
      const res = await api.ads.saveConfig({
        adAccountId,
        accessToken: tokenInput.trim() || undefined,
      });
      setTokenInput('');
      setTokenPreview(res.tokenPreview);
      onNotify(res.message);
      setShowConfig(false);
      await loadData(datePreset, true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể lưu cấu hình Ads.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleCampaign = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setBusyCampaignId(id);
    try {
      const api = getDesktopApi();
      const res = await api.ads.toggleCampaign(id, nextStatus);
      onNotify(res.message);
      if (res.ok) {
        await loadData(datePreset, false);
      }
    } finally {
      setBusyCampaignId(null);
    }
  };

  const handleGenerateAdCopy = async () => {
    setGeneratingCopy(true);
    try {
      const api = getDesktopApi();
      const res = await api.ads.generateAdCopy(newName);
      if (res.ok) {
        setNewPrimaryText(res.primaryText);
        setNewHeadline(res.headline);
        onNotify('✨ AI đã viết xong bài quảng cáo Bánh Giò chuẩn chốt đơn!');
      } else {
        onNotify(res.message || 'Không thể tạo bài Ads bằng AI.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi gọi AI viết bài Ads.');
    } finally {
      setGeneratingCopy(false);
    }
  };

  const handlePickAdImage = async () => {
    try {
      const api = getDesktopApi();
      const res = await api.ads.pickAdImage();
      if (res.ok && res.filePath) {
        setNewImagePath(res.filePath);
        setNewImageName(res.fileName || res.filePath);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể chọn ảnh quảng cáo.');
    }
  };

  const handleLaunchFullAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPrimaryText.trim() || !newHeadline.trim()) return;
    setCreating(true);
    try {
      const api = getDesktopApi();
      const res = await api.ads.launchFullAd({
        campaignName: newName.trim(),
        goal: newGoal,
        dailyBudgetVnd: Math.max(25000, Number(newBudget) || 30000),
        radiusKm: Number(newRadiusKm) || 7,
        ageMin: Math.max(18, Number(newAgeMin) || 18),
        ageMax: Math.min(65, Math.max(Number(newAgeMin) || 18, Number(newAgeMax) || 55)),
        primaryText: newPrimaryText.trim(),
        headline: newHeadline.trim(),
        imagePath: newImagePath,
        status: newStatus,
      });
      onNotify(res.message);
      if (res.ok) {
        setCreateOpen(false);
        await loadData(datePreset, false);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi tạo quảng cáo 3 cấp.');
    } finally {
      setCreating(false);
    }
  };

  const handleAnalyzeAi = async () => {
    setAiLoading(true);
    try {
      const api = getDesktopApi();
      const res = await api.ads.analyzeWithAi(datePreset);
      setAiAdvice(res.advice);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể gọi AI phân tích Ads.');
    } finally {
      setAiLoading(false);
    }
  };

  const campaigns = (overview?.campaigns ?? []).filter((c) => {
    if (statusFilter === 'ACTIVE' && c.effectiveStatus !== 'ACTIVE' && c.status !== 'ACTIVE') return false;
    if (statusFilter === 'PAUSED' && c.status !== 'PAUSED' && c.effectiveStatus !== 'PAUSED') return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q);
    }
    return true;
  });

  const acc = overview?.account;
  const totals = overview?.totals;

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-rose-500 flex items-center justify-center text-white shadow-md shadow-orange-500/20">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-zinc-100">Chạy Ads — Facebook &amp; Instagram</span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                  acc?.connected
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {acc?.connected ? `Đã kết nối · act_${acc.adAccountId}` : 'Chưa kết nối Token Ads'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {acc?.accountName
                ? `Tài khoản: ${acc.accountName} (${acc.currency})`
                : 'Kết nối Meta Marketing API v21.0 để theo dõi & quản lý chiến dịch thật ngay trong App'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={datePreset}
            onChange={(e) => setDatePreset(e.target.value as AdsDatePreset)}
            className="bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-zinc-600"
          >
            <option value="today">Hôm nay</option>
            <option value="last_7d">7 ngày qua</option>
            <option value="last_14d">14 ngày qua</option>
            <option value="last_30d">30 ngày qua</option>
            <option value="maximum">Toàn thời gian</option>
          </select>

          <button
            type="button"
            onClick={() => setShowConfig((s) => !s)}
            className="px-3 py-2 rounded-lg bg-[#1e2129] hover:bg-[#262a34] border border-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-400" /> Token Ads
          </button>

          <button
            type="button"
            onClick={() => void getDesktopApi().ads.openBilling()}
            className="px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
            title="Mở trang Lập hóa đơn & Nạp tiền MoMo/Thẻ chính chủ của Meta"
          >
            <CreditCard className="w-3.5 h-3.5" /> Nạp tiền Ads <ExternalLink className="w-3 h-3" />
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadData(datePreset, true)}
            className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>
      </section>

      {/* Collapsible Token Ads & Ad Account Config */}
      {showConfig && (
        <form
          onSubmit={(e) => void handleSaveConfig(e)}
          className="bg-[#16181d] border border-amber-500/30 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" /> Kết nối Meta Marketing API (Tài khoản Quảng cáo thật)
            </h3>
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="text-zinc-500 hover:text-zinc-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label className="block text-[11px] text-zinc-400 mb-1">ID Tài khoản Quảng cáo (Ad Account ID)</label>
              <input
                type="text"
                required
                value={adAccountId}
                onChange={(e) => setAdAccountId(e.target.value)}
                placeholder="VD: 161933407599246"
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono"
              />
            </div>
            <div className="md:col-span-6">
              <label className="block text-[11px] text-zinc-400 mb-1">
                Token Ads (quyền <code className="text-amber-300">ads_management</code> &amp;{' '}
                <code className="text-amber-300">ads_read</code>) {tokenPreview && `· Đã lưu: ${tokenPreview}`}
              </label>
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Dán User Access Token từ Graph API Explorer (chọn quyền ads_management, ads_read)..."
                className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono"
              />
            </div>
            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={savingConfig}
                className="w-full py-2 px-3 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {savingConfig && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Lưu &amp; Kết nối
              </button>
            </div>
          </div>

          <p className="text-[11px] text-zinc-400 leading-relaxed">
            💡 <strong className="text-zinc-200">Cách lấy Token Ads trong 15 giây:</strong> Vào{' '}
            <span className="font-mono text-sky-400">developers.facebook.com/tools/explorer</span> → Chọn App{' '}
            <strong>banhnhalaam</strong> → Mục <em>Người dùng hoặc Trang</em> chọn <strong>Mã truy cập của người dùng</strong> → Thêm 2 quyền{' '}
            <code className="text-amber-300">ads_management</code> + <code className="text-amber-300">ads_read</code> → bấm{' '}
            <strong>Generate Access Token</strong> rồi dán vào đây!
          </p>
        </form>
      )}

      {/* Error banner if API returned an error */}
      {overview && !overview.ok && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div>{overview.message}</div>
        </div>
      )}

      {/* 6 Real KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5">
          <div className="text-[11px] text-zinc-400">Chiến dịch</div>
          <div className="text-xl font-bold text-zinc-100 mt-1">
            {totals ? `${totals.activeCampaigns} / ${totals.totalCampaigns}` : '0 / 0'}
          </div>
          <div className="text-[11px] text-emerald-400 mt-0.5">Đang chạy / Tổng</div>
        </div>

        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5">
          <div className="text-[11px] text-zinc-400">Chi tiêu (kỳ chọn)</div>
          <div className="text-xl font-bold text-orange-400 mt-1">
            {formatVnd(totals?.totalSpend ?? 0)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Dữ liệu thật Meta</div>
        </div>

        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5">
          <div className="text-[11px] text-zinc-400">Kết quả (Tin nhắn/Click)</div>
          <div className="text-xl font-bold text-emerald-400 mt-1">
            {formatNumber(totals?.totalResults ?? 0)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Tổng lượt kết quả</div>
        </div>

        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5">
          <div className="text-[11px] text-zinc-400">Chi phí / Kết quả</div>
          <div className="text-xl font-bold text-zinc-100 mt-1">
            {totals && totals.avgCostPerResult > 0 ? formatVnd(totals.avgCostPerResult) : '—'}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Trung bình thực tế</div>
        </div>

        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5">
          <div className="text-[11px] text-zinc-400">Lượt tiếp cận Ads</div>
          <div className="text-xl font-bold text-sky-400 mt-1">
            {formatNumber(totals?.totalReach ?? 0)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Hiển thị: {formatNumber(totals?.totalImpressions ?? 0)}</div>
        </div>

        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-3.5">
          <div className="text-[11px] text-zinc-400 flex items-center gap-1">
            <Wallet className="w-3 h-3 text-amber-400" /> Số dư / Đã chi TK
          </div>
          <div className="text-lg font-bold text-zinc-100 mt-1 truncate">
            {formatVnd(acc?.balance ?? 0)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
            Tổng đã chi: {formatVnd(acc?.amountSpent ?? 0)}
          </div>
        </div>
      </div>

      {/* Campaigns Table + Quick Actions */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm chiến dịch..."
                className="bg-[#1c1f26] border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-200 w-48 focus:outline-none focus:border-zinc-600"
              />
            </div>

            {(['all', 'ACTIVE', 'PAUSED'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  statusFilter === tab
                    ? 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
                    : 'bg-[#1c1f26] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                {tab === 'all'
                  ? `Tất cả (${totals?.totalCampaigns ?? 0})`
                  : tab === 'ACTIVE'
                    ? `Đang chạy (${totals?.activeCampaigns ?? 0})`
                    : `Tạm dừng (${totals?.pausedCampaigns ?? 0})`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={aiLoading || !acc?.connected}
              onClick={() => void handleAnalyzeAi()}
              className="px-3 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-purple-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              AI Đề xuất tối ưu
            </button>

            <button
              type="button"
              onClick={() => void getDesktopApi().ads.openAdsManager()}
              className="px-3 py-1.5 rounded-lg bg-[#1e2129] hover:bg-[#262a34] border border-zinc-700 text-xs text-zinc-300 inline-flex items-center gap-1"
            >
              Mở Meta Ads <ExternalLink className="w-3 h-3" />
            </button>

            <button
              type="button"
              disabled={!acc?.connected}
              onClick={() => setCreateOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-400 hover:to-rose-400 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shadow-orange-500/20 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" /> Tạo &amp; Chạy Quảng Cáo
            </button>
          </div>
        </div>

        {/* AI Optimization Advice Box */}
        {aiAdvice && (
          <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-3.5 text-xs text-zinc-200 whitespace-pre-line leading-relaxed relative">
            <button
              type="button"
              onClick={() => setAiAdvice(null)}
              className="absolute top-2.5 right-2.5 text-zinc-400 hover:text-zinc-100"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="font-bold text-purple-300 mb-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Đề xuất tối ưu từ AI Gemini:
            </div>
            {aiAdvice}
          </div>
        )}

        {/* Table */}
        {loading ? (
          <div className="py-10 text-center text-xs text-zinc-400">Đang tải dữ liệu Meta Marketing API...</div>
        ) : campaigns.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-400 border border-dashed border-zinc-800 rounded-xl">
            {acc?.connected
              ? 'Chưa có chiến dịch nào khớp bộ lọc. Bấm "+ Tạo chiến dịch" để tạo mới ngay!'
              : 'Hãy bấm nút "Token Ads" ở trên để kết nối tài khoản quảng cáo Facebook thật của bạn.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500">
                  <th className="py-2.5 pr-3 font-medium">Chiến dịch</th>
                  <th className="py-2.5 px-2 font-medium">Mục tiêu</th>
                  <th className="py-2.5 px-2 font-medium">Trạng thái</th>
                  <th className="py-2.5 px-2 font-medium text-right">Ngân sách/ngày</th>
                  <th className="py-2.5 px-2 font-medium text-right">Chi tiêu</th>
                  <th className="py-2.5 px-2 font-medium text-right">Tiếp cận</th>
                  <th className="py-2.5 px-2 font-medium text-right">Kết quả</th>
                  <th className="py-2.5 px-2 font-medium text-right">Chi phí/KQ</th>
                  <th className="py-2.5 pl-2 font-medium text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {campaigns.map((c) => {
                  const isActive = c.status === 'ACTIVE' || c.effectiveStatus === 'ACTIVE';
                  const isBusy = busyCampaignId === c.id;
                  return (
                    <tr key={c.id} className="hover:bg-[#1c1f26]">
                      <td className="py-3 pr-3 font-medium text-zinc-100 max-w-[240px] truncate" title={c.name}>
                        <div>{c.name}</div>
                        <div className="text-[10px] text-zinc-500 font-mono">ID: {c.id}</div>
                      </td>
                      <td className="py-3 px-2 text-zinc-300">
                        {OBJECTIVE_LABELS[c.objective] || c.objective}
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
                          {isActive ? 'Đang chạy' : 'Tạm dừng'}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right text-zinc-200">
                        {c.dailyBudget > 0 ? formatVnd(c.dailyBudget) : 'Theo nhóm QC'}
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-orange-300">
                        {formatVnd(c.spend)}
                      </td>
                      <td className="py-3 px-2 text-right text-zinc-300">{formatNumber(c.reach)}</td>
                      <td className="py-3 px-2 text-right font-semibold text-emerald-400">
                        {formatNumber(c.results)}
                      </td>
                      <td className="py-3 px-2 text-right text-zinc-200">
                        {c.costPerResult > 0 ? formatVnd(c.costPerResult) : '—'}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleCampaign(c.id, c.status)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border disabled:opacity-50 ${
                            isActive
                              ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
                              : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : isActive ? (
                            <Pause className="w-3 h-3" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          {isActive ? 'Tạm dừng' : 'Chạy tiếp'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Full 3-Level Ad Launcher Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleLaunchFullAd(e)}
            className="bg-[#16181d] border border-zinc-700 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-orange-400" />
                  Tạo &amp; Chạy Quảng Cáo Trọn Gói (Full 3 Cấp)
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Tự động tạo Chiến dịch → Nhóm QC (Ghim Chợ Sa Đéc + Nút Nhắn Tin Messenger) → Bài Quảng Cáo có ảnh &amp; nội dung AI
                </p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-zinc-400 hover:text-zinc-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Goal Switcher: Messages vs Awareness */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewGoal('messages');
                    if (newName === 'Bánh Giò Nóng Sa Đéc - Nhận Biết') {
                      setNewName('Bánh Giò Nóng Sa Đéc - Tin Nhắn');
                    }
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    newGoal === 'messages'
                      ? 'bg-orange-500/15 border-orange-500/60 text-zinc-100'
                      : 'bg-[#1c1f26]/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>💬 Chạy Tin Nhắn Messenger</span>
                    {newGoal === 'messages' && <span className="text-[10px] text-orange-300">Đang chọn</span>}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    Tối ưu người bấm nút Gửi tin nhắn chốt đơn ngay
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNewGoal('awareness');
                    if (newName === 'Bánh Giò Nóng Sa Đéc - Tin Nhắn') {
                      setNewName('Bánh Giò Nóng Sa Đéc - Nhận Biết');
                    }
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    newGoal === 'awareness'
                      ? 'bg-sky-500/15 border-sky-500/60 text-zinc-100'
                      : 'bg-[#1c1f26]/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>📢 Nhận Biết Khu Vực Sa Đéc</span>
                    {newGoal === 'awareness' && <span className="text-[10px] text-sky-300">Đang chọn</span>}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    Phủ sóng tối đa người quanh Sa Đéc (giá tiếp cận rẻ nhất)
                  </div>
                </button>
              </div>

              {/* Row 1: Name & Daily Budget */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-xs text-zinc-400 mb-1">Tên chiến dịch</label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="VD: Bánh Giò Nóng Sa Đéc - Tin Nhắn"
                    className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-orange-500/60"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block text-xs text-zinc-400 mb-1">Ngân sách / ngày (VNĐ, tối thiểu 25.000đ)</label>
                  <input
                    type="number"
                    min={25000}
                    step={5000}
                    required
                    value={newBudget}
                    onChange={(e) => setNewBudget(Number(e.target.value) || 0)}
                    className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-orange-300 font-bold focus:outline-none focus:border-orange-500/60"
                  />
                </div>
              </div>

              {/* Row 2: Sa Dec Radius, Age, Status */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 bg-[#1c1f26]/60 border border-zinc-800/80 rounded-xl p-3">
                <div className="col-span-2 sm:col-span-4">
                  <label className="text-[11px] text-zinc-400 mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-rose-400" /> Bán kính quanh Chợ Sa Đéc
                  </label>
                  <select
                    value={newRadiusKm}
                    onChange={(e) => setNewRadiusKm(Number(e.target.value))}
                    className="w-full bg-[#16181d] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                  >
                    <option value={3}>3 km (Gần Chợ Sa Đéc)</option>
                    <option value={5}>5 km (Nội ô Sa Đéc)</option>
                    <option value={7}>7 km (Khuyên dùng · Toàn TP. Sa Đéc)</option>
                    <option value={9}>9 km (Sa Đéc + vùng ven)</option>
                    <option value={12}>12 km (Mở rộng)</option>
                    <option value={15}>15 km (Rộng · Vùng ven Sa Đéc)</option>
                    <option value={20}>20 km (Toàn vùng lân cận)</option>
                  </select>
                </div>

                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-[11px] text-zinc-400 mb-1">Tuổi từ</label>
                  <input
                    type="number"
                    min={18}
                    max={65}
                    value={newAgeMin}
                    onChange={(e) => setNewAgeMin(Number(e.target.value) || 18)}
                    className="w-full bg-[#16181d] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                  />
                </div>

                <div className="col-span-1 sm:col-span-2">
                  <label className="block text-[11px] text-zinc-400 mb-1">Đến tuổi</label>
                  <input
                    type="number"
                    min={18}
                    max={65}
                    value={newAgeMax}
                    onChange={(e) => setNewAgeMax(Number(e.target.value) || 55)}
                    className="w-full bg-[#16181d] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                  />
                </div>

                <div className="col-span-2 sm:col-span-4">
                  <label className="block text-[11px] text-zinc-400 mb-1">Trạng thái sau khi tạo</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as typeof newStatus)}
                    className="w-full bg-[#16181d] border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                  >
                    <option value="PAUSED">Tạm dừng (Kiểm tra rồi bật)</option>
                    <option value="ACTIVE">Bật chạy ngay lập tức</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Primary Text + AI Writer Button */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-zinc-300">Nội dung bài quảng cáo (Primary Text)</label>
                  <button
                    type="button"
                    disabled={generatingCopy}
                    onClick={() => void handleGenerateAdCopy()}
                    className="px-3 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {generatingCopy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                    )}
                    {generatingCopy ? 'AI đang viết bài Ads...' : '✨ AI tự viết bài Ads'}
                  </button>
                </div>
                <textarea
                  rows={5}
                  required
                  value={newPrimaryText}
                  onChange={(e) => setNewPrimaryText(e.target.value)}
                  placeholder="Nhập nội dung quảng cáo hoặc bấm nút ✨ AI tự viết bài Ads ở góc phải..."
                  className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 leading-relaxed focus:outline-none focus:border-purple-500/60"
                />
              </div>

              {/* Row 4: Headline */}
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Tiêu đề dưới ảnh (Headline · kế bên nút Gửi tin nhắn)</label>
                <input
                  type="text"
                  required
                  value={newHeadline}
                  onChange={(e) => setNewHeadline(e.target.value)}
                  placeholder="VD: Bánh Giò Nóng 2 Trứng Cút - Giao Nóng Sa Đéc"
                  className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-orange-500/60"
                />
              </div>

              {/* Row 5: Ad Image Picker */}
              <div className="bg-[#1c1f26]/60 border border-zinc-800/80 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-zinc-400">Ảnh chạy quảng cáo (tự động upload lên Meta Ads)</div>
                  <div className="text-xs font-medium text-zinc-200 truncate mt-0.5">
                    {newImageName
                      ? `🖼️ ${newImageName}`
                      : '🥟 banh-gio-10.jpg — Ảnh Bánh Giò cắt đôi 2 trứng cút (Mặc định)'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {newImagePath && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewImagePath(undefined);
                        setNewImageName('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300"
                    >
                      Dùng ảnh mặc định
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePickAdImage()}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" /> Chọn ảnh từ máy
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-400 hover:to-rose-400 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
                {creating ? 'Đang tạo 3 cấp trên Meta...' : 'Tạo & Chạy Quảng Cáo (Full 3 Cấp)'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
