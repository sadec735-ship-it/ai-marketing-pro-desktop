import React from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Database,
  Facebook,
  FileClock,
  FolderKanban,
  Globe,
  Home,
  Instagram,
  Megaphone,
  Music2,
  PenTool,
  Search,
  Settings,
  AtSign,
  Users,
} from 'lucide-react';

export type NavTabId =
  | 'dashboard'
  | 'reports'
  | 'agents'
  | 'create'
  | 'library'
  | 'schedule'
  | 'groups'
  | 'website'
  | 'ads'
  | 'channel-facebook'
  | 'channel-tiktok'
  | 'channel-instagram'
  | 'channel-threads'
  | 'settings'
  | 'users'
  | 'data'
  | 'logs';

interface SidebarProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  brandName: string;
  brandSubtitle: string;
  onOpenCommandPalette: () => void;
  pendingCount: number;
}

interface NavGroup {
  label: string;
  items: Array<{
    id: NavTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }>;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  brandName,
  brandSubtitle,
  onOpenCommandPalette,
  pendingCount,
}: SidebarProps) {
  const groups: NavGroup[] = [
    {
      label: 'TỔNG QUAN',
      items: [
        { id: 'dashboard', label: 'Bảng điều khiển', icon: Home },
        { id: 'reports', label: 'Báo cáo & Thống kê', icon: BarChart3 },
      ],
    },
    {
      label: 'Nội dung & AI',
      items: [
        { id: 'agents', label: 'AI Agents', icon: Bot },
        { id: 'create', label: 'Tạo nội dung', icon: PenTool },
        { id: 'library', label: 'Kho nội dung', icon: FolderKanban, badge: pendingCount > 0 ? pendingCount : undefined },
        { id: 'schedule', label: 'Lịch đăng bài', icon: CalendarDays },
        { id: 'groups', label: 'Đăng nhóm 1-Click', icon: Users },
        { id: 'website', label: 'Website & Menu', icon: Globe },
        { id: 'ads', label: 'Chạy Ads', icon: Megaphone },
      ],
    },
    {
      label: 'Kênh mạng xã hội',
      items: [
        { id: 'channel-facebook', label: 'Facebook', icon: Facebook },
        { id: 'channel-tiktok', label: 'TikTok', icon: Music2 },
        { id: 'channel-instagram', label: 'Instagram', icon: Instagram },
        { id: 'channel-threads', label: 'Threads', icon: AtSign },
      ],
    },
    {
      label: 'Hệ thống',
      items: [
        { id: 'settings', label: 'Cấu hình', icon: Settings },
        { id: 'users', label: 'Người dùng', icon: Users },
        { id: 'data', label: 'Dữ liệu', icon: Database },
        { id: 'logs', label: 'Nhật ký hoạt động', icon: FileClock },
      ],
    },
  ];

  return (
    <aside
      className={`flex flex-col bg-[#121317] border-r border-zinc-800/80 select-none transition-all duration-200 ${
        collapsed ? 'w-[70px]' : 'w-[244px]'
      }`}
    >
      {/* Brand header (draggable area) */}
      <div className="app-drag px-3.5 pt-4 pb-3 flex items-center gap-2.5 border-b border-zinc-800/60">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-400 via-pink-500 to-amber-400 flex items-center justify-center shrink-0 shadow-md shadow-rose-500/20 text-lg">
          🧁
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1 app-no-drag">
            <div className="flex items-center justify-between gap-1">
              <span className="font-semibold text-[14px] text-zinc-100 truncate">{brandName}</span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-[11px] text-zinc-400 truncate">{brandSubtitle}</span>
              <span className="text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 border border-zinc-700">
                PRO
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Quick search trigger */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#191b21] hover:bg-[#1f2229] border border-zinc-800/90 text-zinc-400 text-xs transition-colors ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
          title="Tìm chức năng (Ctrl+K)"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
            {!collapsed && <span>Tìm chức năng...</span>}
          </span>
          {!collapsed && (
            <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800/90 text-zinc-400 border border-zinc-700/80">
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-1 space-y-4">
        {groups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                      active
                        ? 'bg-[#252830] text-zinc-100 font-medium shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1a1c22]'
                    } ${collapsed ? 'justify-center' : ''}`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-zinc-100' : 'text-zinc-400'}`} />
                    {!collapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                    {!collapsed && item.badge !== undefined && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Collapse button */}
      <div className="p-2.5 border-t border-zinc-800/70">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-[#1a1c22] transition-colors ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          {collapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          {!collapsed && <span>Thu gọn menu</span>}
        </button>
      </div>
    </aside>
  );
}
