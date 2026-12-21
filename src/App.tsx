import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Search, X } from 'lucide-react';
import type {
  ActivityLog,
  AiAgentDefinition,
  AppSettings,
  ContentPost,
  DashboardOverview,
} from '../shared/types';
import { getDesktopApi } from './lib/api';
import { Sidebar, type NavTabId } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { CreateContentView } from './components/CreateContentView';
import { ContentLibraryView } from './components/ContentLibraryView';
import { ScheduleView } from './components/ScheduleView';
import { AgentsView, ReportsView } from './components/AgentsAndReportsView';
import { ComingSoonChannelView, FacebookChannelView, TikTokChannelView } from './components/ChannelViews';
import { GroupAssistantView } from './components/GroupAssistantView';
import { WebsiteManagerView } from './components/WebsiteManagerView';
import { AdsManagerView } from './components/AdsManagerView';
import { DataView, LogsView, SettingsView, UsersView } from './components/SystemViews';

const PAGE_META: Record<NavTabId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Bảng điều khiển',
    subtitle: 'Xin chào, Owner! 👋 Cùng quản lý hoạt động AI Marketing hôm nay nhé.',
  },
  reports: {
    title: 'Báo cáo & Thống kê',
    subtitle: 'Theo dõi tăng trưởng tiếp cận, tương tác và hiệu suất từng bài đăng Facebook.',
  },
  agents: {
    title: 'AI Agents',
    subtitle: '12 chuyên gia AI sẵn sàng tự động viết kịch bản, tối ưu bài đăng và phân tích dữ liệu.',
  },
  create: {
    title: 'Tạo nội dung AI Studio',
    subtitle: 'Chọn AI Agent, gọi Google Gemini viết kịch bản và đăng tự động lên Facebook Fanpage.',
  },
  library: {
    title: 'Kho nội dung',
    subtitle: 'Quản lý tập trung toàn bộ bản nháp, hàng đợi phê duyệt, lịch đăng và bài đã xuất bản.',
  },
  schedule: {
    title: 'Lịch đăng bài',
    subtitle: 'Bộ lập lịch nền tự động kiểm tra và đăng bài lên Facebook đúng khung giờ vàng.',
  },
  groups: {
    title: 'Trợ lý đăng nhóm 1-Click',
    subtitle: 'AI tự viết bài biến tấu độc nhất cho từng hội nhóm Facebook — Copy & Mở nhóm nhanh, an toàn 100%.',
  },
  website: {
    title: 'Website & Thực đơn Online',
    subtitle: 'Quản lý bảng giá, combo và đẩy cập nhật trực tiếp lên Website đặt Bánh Giò Nóng Sa Đéc.',
  },
  ads: {
    title: 'Chạy Ads (Meta Marketing API)',
    subtitle: 'Theo dõi chi tiêu thật, bật/tắt chiến dịch, nạp tiền Meta Billing và phân tích tối ưu bằng AI.',
  },
  'channel-facebook': {
    title: 'Kênh Facebook',
    subtitle: 'Cấu hình Facebook Graph API chính thức hoặc chạy chế độ Test/Mock để kiểm thử ngay.',
  },
  'channel-tiktok': {
    title: 'Kênh TikTok',
    subtitle: 'Cấu hình TikTok Content Posting API v2 hoặc chế độ Test/Mock để tự động đăng Video 9:16.',
  },
  'channel-instagram': {
    title: 'Kênh Instagram',
    subtitle: 'Quản lý kết nối và chỉ số kênh Instagram (Phase 2).',
  },
  'channel-threads': {
    title: 'Kênh Threads',
    subtitle: 'Quản lý kết nối và chỉ số kênh Threads (Phase 2).',
  },
  settings: {
    title: 'Cấu hình hệ thống',
    subtitle: 'Quản lý Google Gemini API Key (mã hóa DPAPI), chọn model và hồ sơ thương hiệu.',
  },
  users: {
    title: 'Người dùng',
    subtitle: 'Quản lý tài khoản Owner và quyền vận hành trong workspace cục bộ.',
  },
  data: {
    title: 'Dữ liệu & Sao lưu',
    subtitle: 'Xuất bản sao lưu SQLite/JSON cục bộ hoặc khôi phục dữ liệu mẫu.',
  },
  logs: {
    title: 'Nhật ký hoạt động',
    subtitle: 'Theo dõi toàn bộ lịch sử sinh nội dung AI, phê duyệt và đăng bài Facebook.',
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rangeDays, setRangeDays] = useState(7);
  const [selectedAgentForStudio, setSelectedAgentForStudio] = useState<string | null>(null);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [agents, setAgents] = useState<AiAgentDefinition[]>([]);
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [syncingLive, setSyncingLive] = useState(false);
  const [didInitialSync, setDidInitialSync] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const api = getDesktopApi();
      const [ov, ag, ps, st, lg] = await Promise.all([
        api.dashboard.getOverview(rangeDays),
        api.agents.list(),
        api.posts.list(),
        api.settings.get(),
        api.system.listLogs(80),
      ]);
      setOverview(ov);
      setAgents(ag);
      setPosts(ps);
      setSettings(st);
      setLogs(lg);
      setInitError(null);
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Không thể khởi tải dữ liệu ứng dụng.');
    } finally {
      setLoading(false);
    }
  }, [rangeDays]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSyncLive = useCallback(
    async (silent = false) => {
      setSyncingLive(true);
      try {
        const api = getDesktopApi();
        const res = await api.dashboard.syncLive();
        await refreshAll();
        if (!silent) {
          showToast(res.message);
        }
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : 'Lỗi khi đồng bộ dữ liệu thật.');
        }
      } finally {
        setSyncingLive(false);
      }
    },
    [refreshAll, showToast]
  );

  // Auto-sync live Facebook data once on app launch when Live mode is configured
  useEffect(() => {
    if (!didInitialSync && settings && settings.facebookMode === 'live' && settings.hasFacebookToken) {
      setDidInitialSync(true);
      void handleSyncLive(true);
    }
  }, [didInitialSync, settings, handleSyncLive]);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectAgent = (agentId: string) => {
    setSelectedAgentForStudio(agentId);
    setActiveTab('create');
  };

  const handleApprovePost = async (id: string) => {
    setBusyPostId(id);
    try {
      const api = getDesktopApi();
      await api.posts.approve(id);
      await refreshAll();
      showToast('Đã phê duyệt bài viết!');
    } finally {
      setBusyPostId(null);
    }
  };

  const handleRejectPost = async (id: string) => {
    setBusyPostId(id);
    try {
      const api = getDesktopApi();
      await api.posts.reject(id);
      await refreshAll();
      showToast('Đã từ chối bài viết.');
    } finally {
      setBusyPostId(null);
    }
  };

  const handlePublishNow = async (id: string) => {
    setBusyPostId(id);
    try {
      const api = getDesktopApi();
      const res = await api.posts.publishNow(id);
      await refreshAll();
      showToast(res.message);
    } finally {
      setBusyPostId(null);
    }
  };

  const handleSchedulePost = async (id: string, scheduledAt: string) => {
    setBusyPostId(id);
    try {
      const api = getDesktopApi();
      await api.posts.schedule(id, scheduledAt);
      await refreshAll();
      showToast('Đã lên lịch tự động đăng Facebook!');
    } finally {
      setBusyPostId(null);
    }
  };

  const handleDeletePost = async (id: string) => {
    setBusyPostId(id);
    try {
      const api = getDesktopApi();
      await api.posts.delete(id);
      await refreshAll();
      showToast('Đã xóa bài viết khỏi kho nội dung.');
    } finally {
      setBusyPostId(null);
    }
  };

  const handleToggleScheduler = async (enabled: boolean) => {
    if (!settings) return;
    const api = getDesktopApi();
    await api.settings.saveBrand({
      brandName: settings.brandName,
      brandSubtitle: settings.brandSubtitle,
      brandDescription: settings.brandDescription,
      brandTone: settings.brandTone,
      brandPhone: settings.brandPhone,
      targetAudience: settings.targetAudience,
      geminiModel: settings.geminiModel,
      schedulerEnabled: enabled,
      autoApproveAi: settings.autoApproveAi,
    });
    await refreshAll();
    showToast(enabled ? 'Đã bật bộ lập lịch tự động đăng!' : 'Đã tạm dừng bộ lập lịch tự động.');
  };

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#0d0e11] flex items-center justify-center text-zinc-400 text-sm">
        Đang khởi động AI Marketing Pro Desktop...
      </div>
    );
  }

  if (initError || !overview || !settings) {
    return (
      <div className="h-screen w-screen bg-[#0d0e11] flex items-center justify-center p-6">
        <div className="bg-[#16181d] border border-zinc-800 rounded-2xl p-6 max-w-md text-center space-y-3">
          <div className="text-base font-bold text-zinc-100">Không thể kết nối Electron Main Process</div>
          <p className="text-xs text-zinc-400">{initError}</p>
        </div>
      </div>
    );
  }

  const pageMeta = PAGE_META[activeTab];
  const commandItems = (Object.keys(PAGE_META) as NavTabId[]).filter(
    (k) =>
      PAGE_META[k].title.toLowerCase().includes(commandQuery.toLowerCase()) ||
      PAGE_META[k].subtitle.toLowerCase().includes(commandQuery.toLowerCase())
  );

  return (
    <div className="h-screen w-screen flex bg-[#0d0e11] text-zinc-100 overflow-hidden">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        brandName={settings.brandName}
        brandSubtitle={settings.brandSubtitle}
        onOpenCommandPalette={() => setCommandOpen(true)}
        pendingCount={overview.pendingApprovals.length}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar
          title={pageMeta.title}
          subtitle={pageMeta.subtitle}
          rangeDays={rangeDays}
          onRangeChange={setRangeDays}
          unreadNotifications={overview.pendingApprovals.length}
          onOpenLogs={() => setActiveTab('logs')}
          facebookMode={settings.facebookMode}
          schedulerEnabled={settings.schedulerEnabled}
          syncingLive={syncingLive}
          onSyncLive={() => void handleSyncLive(false)}
        />

        <main className="flex-1 overflow-y-auto px-6 pb-6 pt-2">
          {activeTab === 'dashboard' && (
            <DashboardView
              overview={overview}
              agents={agents}
              onNavigate={setActiveTab}
              onSelectAgent={handleSelectAgent}
              onApprovePost={handleApprovePost}
              onRejectPost={handleRejectPost}
              busyPostId={busyPostId}
            />
          )}

          {activeTab === 'reports' && <ReportsView overview={overview} posts={posts} />}

          {activeTab === 'agents' && (
            <AgentsView agents={agents} onSelectAgent={handleSelectAgent} />
          )}

          {activeTab === 'create' && (
            <CreateContentView
              agents={agents}
              settings={settings}
              initialAgentId={selectedAgentForStudio}
              onPostSaved={async (msg) => {
                await refreshAll();
                showToast(msg);
              }}
              onGoSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'library' && (
            <ContentLibraryView
              posts={posts}
              busyPostId={busyPostId}
              onCreateNew={() => setActiveTab('create')}
              onApprove={handleApprovePost}
              onReject={handleRejectPost}
              onPublishNow={handlePublishNow}
              onSchedule={handleSchedulePost}
              onDelete={handleDeletePost}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleView
              posts={posts}
              settings={settings}
              busyPostId={busyPostId}
              onToggleScheduler={handleToggleScheduler}
              onPublishNow={handlePublishNow}
              onCreateNew={() => setActiveTab('create')}
            />
          )}

          {activeTab === 'groups' && <GroupAssistantView onNotify={showToast} />}

          {activeTab === 'website' && <WebsiteManagerView onNotify={showToast} />}

          {activeTab === 'ads' && <AdsManagerView onNotify={showToast} />}

          {activeTab === 'channel-facebook' && (
            <FacebookChannelView
              settings={settings}
              posts={posts}
              onSettingsUpdated={async (_s, msg) => {
                await refreshAll();
                if (msg) showToast(msg);
              }}
              onPublishNow={handlePublishNow}
            />
          )}

          {activeTab === 'channel-tiktok' && (
            <TikTokChannelView
              settings={settings}
              onSettingsUpdated={async (_s, msg) => {
                await refreshAll();
                if (msg) showToast(msg);
              }}
            />
          )}

          {(activeTab === 'channel-instagram' || activeTab === 'channel-threads') && (
            <ComingSoonChannelView
              platform={activeTab.replace('channel-', '') as 'instagram' | 'threads'}
              onGoFacebook={() => setActiveTab('channel-facebook')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onSettingsUpdated={async (_s, msg) => {
                await refreshAll();
                if (msg) showToast(msg);
              }}
            />
          )}

          {activeTab === 'users' && <UsersView />}

          {activeTab === 'data' && (
            <DataView
              onDataChanged={async (msg) => {
                await refreshAll();
                showToast(msg);
              }}
            />
          )}

          {activeTab === 'logs' && <LogsView logs={logs} />}
        </main>
      </div>

      {/* Command Palette (Ctrl+K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-start justify-center pt-24 p-4"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="bg-[#16181d] border border-zinc-700 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-zinc-400" />
              <input
                autoFocus
                type="text"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Tìm nhanh màn hình hoặc chức năng..."
                className="flex-1 bg-transparent text-sm text-zinc-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="text-zinc-500 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {commandItems.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setCommandOpen(false);
                    setCommandQuery('');
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#232730] transition-colors"
                >
                  <div className="text-xs font-medium text-zinc-100">{PAGE_META[tab].title}</div>
                  <div className="text-[11px] text-zinc-500 truncate">{PAGE_META[tab].subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#1c2028] border border-emerald-500/40 text-zinc-100 px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
