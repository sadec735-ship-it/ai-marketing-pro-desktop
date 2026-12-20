import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  Loader2,
  RotateCcw,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { ActivityLog, AppSettings, GeminiModelId } from '../../shared/types';
import { getDesktopApi } from '../lib/api';
import { formatDateTime } from '../lib/format';

export function SettingsView({
  settings,
  onSettingsUpdated,
}: {
  settings: AppSettings;
  onSettingsUpdated: (settings: AppSettings, toast?: string) => Promise<void>;
}) {
  const [geminiKey, setGeminiKey] = useState('');
  const [savingKey, setSavingKey] = useState(false);

  const [brandName, setBrandName] = useState(settings.brandName);
  const [brandSubtitle, setBrandSubtitle] = useState(settings.brandSubtitle);
  const [brandDescription, setBrandDescription] = useState(settings.brandDescription);
  const [brandTone, setBrandTone] = useState(settings.brandTone);
  const [brandPhone, setBrandPhone] = useState(settings.brandPhone || '');
  const [targetAudience, setTargetAudience] = useState(settings.targetAudience);
  const [geminiModel, setGeminiModel] = useState<GeminiModelId>(settings.geminiModel);
  const [schedulerEnabled, setSchedulerEnabled] = useState(settings.schedulerEnabled);
  const [autoApproveAi, setAutoApproveAi] = useState(settings.autoApproveAi);
  const [savingBrand, setSavingBrand] = useState(false);

  const handleSaveGeminiKey = async () => {
    if (!geminiKey.trim()) return;
    setSavingKey(true);
    try {
      const api = getDesktopApi();
      const updated = await api.settings.saveGeminiKey(geminiKey.trim());
      setGeminiKey('');
      await onSettingsUpdated(updated, 'Đã mã hóa và lưu Google Gemini API Key thành công!');
    } finally {
      setSavingKey(false);
    }
  };

  const handleClearGeminiKey = async () => {
    setSavingKey(true);
    try {
      const api = getDesktopApi();
      const updated = await api.settings.clearGeminiKey();
      await onSettingsUpdated(updated, 'Đã xóa Gemini API Key khỏi máy.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleSaveBrand = async () => {
    setSavingBrand(true);
    try {
      const api = getDesktopApi();
      const updated = await api.settings.saveBrand({
        brandName,
        brandSubtitle,
        brandDescription,
        brandTone,
        brandPhone,
        targetAudience,
        geminiModel,
        schedulerEnabled,
        autoApproveAi,
      });
      await onSettingsUpdated(updated, 'Đã lưu cấu hình thương hiệu & hệ thống!');
    } finally {
      setSavingBrand(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Gemini API Key (BYOK) */}
      <div className="xl:col-span-5 space-y-4">
        <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">Google Gemini API (BYOK)</h2>
                <p className="text-[11px] text-zinc-400">Mã hóa an toàn bằng Windows DPAPI (safeStorage)</p>
              </div>
            </div>
            {settings.hasGeminiApiKey && (
              <span className="text-[11px] text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Đã cấu hình
              </span>
            )}
          </div>

          {settings.hasGeminiApiKey && (
            <div className="p-3 rounded-lg bg-[#1c1f26] border border-zinc-800 flex items-center justify-between text-xs">
              <span className="font-mono text-zinc-300">{settings.geminiKeyPreview}</span>
              <button
                type="button"
                disabled={savingKey}
                onClick={() => void handleClearGeminiKey()}
                className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 text-[11px]"
              >
                <Trash2 className="w-3 h-3" /> Xóa khóa
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">Nhập Google Gemini API Key mới</label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-zinc-600"
            />
          </div>

          <button
            type="button"
            disabled={savingKey || geminiKey.trim().length < 10}
            onClick={() => void handleSaveGeminiKey()}
            className="w-full py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {savingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Lưu & Mã hóa Gemini API Key
          </button>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Lấy khóa API miễn phí hoặc trả phí tại Google AI Studio (aistudio.google.com). Khóa được lưu cục bộ trên máy bạn, không gửi ra máy chủ trung gian.
          </p>
        </div>
      </div>

      {/* Brand & Model Settings */}
      <div className="xl:col-span-7 bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Hồ sơ thương hiệu & Mô hình AI</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Tên thương hiệu / Cửa hàng</label>
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Phụ đề workspace</label>
            <input
              type="text"
              value={brandSubtitle}
              onChange={(e) => setBrandSubtitle(e.target.value)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Mô tả sản phẩm / Giá trị cốt lõi (AI dùng làm ngữ cảnh)</label>
          <textarea
            rows={2}
            value={brandDescription}
            onChange={(e) => setBrandDescription(e.target.value)}
            className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 resize-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Giọng điệu mặc định</label>
            <input
              type="text"
              value={brandTone}
              onChange={(e) => setBrandTone(e.target.value)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Mô hình Google Gemini mặc định</label>
            <select
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value as GeminiModelId)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen (Khuyên dùng — Nhanh & Cân bằng)</option>
              <option value="gemini-4-neon">gemini-4-neon (Kịch bản & Chiến lược chuyên sâu)</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Tốc độ tối đa, tiết kiệm chi phí)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Số điện thoại / Hotline Zalo (AI tự động chèn vào cuối mọi bài viết)
            </label>
            <input
              type="text"
              value={brandPhone}
              onChange={(e) => setBrandPhone(e.target.value)}
              placeholder="VD: 0909 123 456"
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-emerald-300 font-medium focus:outline-none focus:border-emerald-500/50"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Khách hàng mục tiêu</label>
            <input
              type="text"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2.5">
          <label className="flex items-center justify-between p-3 rounded-lg bg-[#1c1f26] border border-zinc-800 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-zinc-200">Tự động đăng bài theo lịch hẹn</div>
              <div className="text-[11px] text-zinc-500">Tiến trình nền sẽ tự động đăng các bài ở trạng thái "Đã lên lịch" khi đến giờ</div>
            </div>
            <input
              type="checkbox"
              checked={schedulerEnabled}
              onChange={(e) => setSchedulerEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-lg bg-[#1c1f26] border border-zinc-800 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-zinc-200">Tự động duyệt bài từ AI Agent</div>
              <div className="text-[11px] text-zinc-500">Tắt tùy chọn này để luôn giữ bước Human-in-the-Loop duyệt bài trước khi đăng</div>
            </div>
            <input
              type="checkbox"
              checked={autoApproveAi}
              onChange={(e) => setAutoApproveAi(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={savingBrand}
          onClick={() => void handleSaveBrand()}
          className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          {savingBrand && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Lưu toàn bộ cấu hình
        </button>
      </div>
    </div>
  );
}

export function UsersView() {
  const members = [
    { name: 'Owner', role: 'Chủ sở hữu (Admin)', status: 'Đang hoạt động', scope: 'Toàn quyền cấu hình, duyệt & đăng bài' },
    { name: 'AI Content Team (12 Agents)', role: 'Trợ lý AI tự động', status: 'Sẵn sàng', scope: 'Tạo kịch bản, gợi ý lịch & phân tích' },
  ];

  return (
    <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-4 max-w-3xl">
      <div className="flex items-center gap-2.5">
        <Shield className="w-5 h-5 text-emerald-400" />
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">Người dùng & Phân quyền cục bộ</h2>
          <p className="text-xs text-zinc-400">Chế độ Desktop cá nhân (Local-first)</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {members.map((m) => (
          <div key={m.name} className="p-3.5 rounded-xl bg-[#1c1f26] border border-zinc-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-zinc-800 flex items-center justify-center text-zinc-200">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-zinc-100">{m.name}</div>
                <div className="text-[11px] text-zinc-400">{m.role} · {m.scope}</div>
              </div>
            </div>
            <span className="text-[11px] text-emerald-400 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
              {m.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataView({ onDataChanged }: { onDataChanged: (msg: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setBusy(true);
    try {
      const api = getDesktopApi();
      const res = await api.system.exportData();
      await onDataChanged(res.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const api = getDesktopApi();
      const res = await api.system.resetSeed();
      await onDataChanged(res.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
      <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-zinc-100 font-semibold text-sm">
          <Database className="w-4 h-4 text-sky-400" /> Sao lưu dữ liệu SQLite (Export JSON)
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Xuất toàn bộ bài viết, kịch bản AI, cấu hình thương hiệu và nhật ký hoạt động ra tệp JSON để lưu trữ an toàn (không bao gồm API Key/Token bí mật).
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleExport()}
          className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Xuất tệp sao lưu (.json)
        </button>
      </div>

      <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-zinc-100 font-semibold text-sm">
          <RotateCcw className="w-4 h-4 text-amber-400" /> Xóa sạch dữ liệu mẫu demo
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Dọn sạch toàn bộ bài viết mẫu hoặc số liệu giả lập còn sót lại để bảng điều khiển chỉ hiển thị 100% dữ liệu thật. Không xóa Gemini API Key hay Token Facebook/TikTok.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReset()}
          className="px-4 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Xóa dữ liệu demo
        </button>
      </div>
    </div>
  );
}

export function LogsView({ logs }: { logs: ActivityLog[] }) {
  const statusBadge: Record<ActivityLog['status'], string> = {
    success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    info: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    warning: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    error: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  };

  return (
    <div className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
      <h2 className="text-sm font-semibold text-zinc-100 mb-3">Nhật ký hoạt động hệ thống ({logs.length})</h2>
      <div className="space-y-2">
        {logs.map((log) => (
          <div
            key={log.id}
            className="p-3 rounded-lg bg-[#1c1f26] border border-zinc-800/70 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${statusBadge[log.status]}`}>
                  {log.category}
                </span>
                <span className="text-xs font-medium text-zinc-100">{log.action}</span>
              </div>
              <div className="text-xs text-zinc-400 mt-1">{log.description}</div>
            </div>
            <div className="text-[11px] text-zinc-500 shrink-0">{formatDateTime(log.createdAt)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
