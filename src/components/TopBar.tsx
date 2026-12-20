import React from 'react';
import { Bell, Calendar, ChevronDown, Minus, RefreshCw, Square, User, X } from 'lucide-react';
import { getDesktopApi } from '../lib/api';

interface TopBarProps {
  title: string;
  subtitle: string;
  rangeDays: number;
  onRangeChange: (days: number) => void;
  unreadNotifications: number;
  onOpenLogs: () => void;
  facebookMode: 'mock' | 'live';
  schedulerEnabled: boolean;
  syncingLive?: boolean;
  onSyncLive?: () => void;
}

export function TopBar({
  title,
  subtitle,
  rangeDays,
  onRangeChange,
  unreadNotifications,
  onOpenLogs,
  facebookMode,
  schedulerEnabled,
  syncingLive = false,
  onSyncLive,
}: TopBarProps) {
  const handleWindowAction = (action: 'minimize' | 'maximize' | 'close') => {
    try {
      const api = getDesktopApi();
      void api.window[action]();
    } catch {
      // Browser preview fallback
    }
  };

  return (
    <header className="shrink-0 bg-[#0d0e11] border-b border-zinc-800/60">
      {/* Native frameless window control bar */}
      <div className="app-drag h-8 px-4 flex items-center justify-between text-[11px] text-zinc-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${schedulerEnabled ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
            Auto-Post Scheduler: {schedulerEnabled ? 'Đang chạy' : 'Tạm dừng'}
          </span>
          <span className="text-zinc-700">•</span>
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${facebookMode === 'live' ? 'bg-sky-400' : 'bg-amber-400'}`} />
            Facebook: {facebookMode === 'live' ? 'Live Graph API' : 'Chế độ Test/Mock'}
          </span>
        </div>
        <div className="app-no-drag flex items-center">
          <button
            type="button"
            onClick={() => handleWindowAction('minimize')}
            className="w-9 h-7 flex items-center justify-center text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 rounded transition-colors"
            title="Thu nhỏ"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleWindowAction('maximize')}
            className="w-9 h-7 flex items-center justify-center text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 rounded transition-colors"
            title="Phóng to / Khôi phục"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleWindowAction('close')}
            className="w-9 h-7 flex items-center justify-center text-zinc-400 hover:bg-rose-600 hover:text-white rounded transition-colors"
            title="Đóng ứng dụng"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main page header */}
      <div className="px-6 pt-1 pb-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-bold tracking-tight text-zinc-100 truncate">{title}</h1>
          <p className="text-xs text-zinc-400 mt-0.5 truncate">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Live sync button */}
          {onSyncLive && (
            <button
              type="button"
              disabled={syncingLive}
              onClick={onSyncLive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17191f] hover:bg-[#1e2129] border border-zinc-800 hover:border-emerald-500/40 text-xs text-zinc-200 transition-colors disabled:opacity-60"
              title="Đồng bộ bài viết & số liệu thật từ Facebook Fanpage"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${syncingLive ? 'animate-spin' : ''}`} />
              <span>{syncingLive ? 'Đang đồng bộ...' : 'Đồng bộ thật'}</span>
            </button>
          )}

          {/* Date filter */}
          <div className="relative flex items-center">
            <Calendar className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none" />
            <select
              value={rangeDays}
              onChange={(e) => onRangeChange(Number(e.target.value))}
              className="appearance-none bg-[#17191f] hover:bg-[#1e2129] border border-zinc-800 rounded-lg pl-8 pr-8 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-600 cursor-pointer"
            >
              <option value={1}>1 ngày (Hôm nay)</option>
              <option value={7}>7 ngày qua</option>
              <option value={14}>14 ngày qua</option>
              <option value={30}>30 ngày qua</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 pointer-events-none" />
          </div>

          {/* Notification bell */}
          <button
            type="button"
            onClick={onOpenLogs}
            className="relative w-9 h-9 rounded-lg bg-[#17191f] hover:bg-[#1e2129] border border-zinc-800 flex items-center justify-center text-zinc-300 transition-colors"
            title="Nhật ký hoạt động & Thông báo"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#17191f]" />
            )}
          </button>

          {/* Owner profile */}
          <div className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-lg bg-[#17191f] border border-zinc-800">
            <div className="w-7 h-7 rounded-full bg-zinc-700 flex items-center justify-center text-zinc-200">
              <User className="w-4 h-4" />
            </div>
            <span className="text-xs font-medium text-zinc-200">Owner</span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
          </div>
        </div>
      </div>
    </header>
  );
}
