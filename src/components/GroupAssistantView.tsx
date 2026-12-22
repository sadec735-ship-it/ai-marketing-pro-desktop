import React, { useCallback, useEffect, useState } from 'react';
import {
  Copy,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type { TargetGroup } from '../../shared/types';
import { getDesktopApi } from '../lib/api';
import { formatRelativeTime } from '../lib/format';

interface GroupAssistantViewProps {
  onNotify: (msg: string) => void;
}

export function GroupAssistantView({ onNotify }: GroupAssistantViewProps) {
  const [groups, setGroups] = useState<TargetGroup[]>([]);
  const [loading, setLoading] = useState(true);

  // Add group form
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [area, setArea] = useState('');
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // AI generation controls
  const [topic, setTopic] = useState(
    'Bánh Giò Nóng mới hấp sáng nay — gói lá chuối tươi, vỏ mềm mịn, nhân đầy thịt băm nấm mèo và 2 trứng cút'
  );
  const [style, setStyle] = useState<'local_market' | 'review' | 'promo' | 'video_script'>('local_market');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [images, setImages] = useState<Array<{ name: string; filePath: string; dataUrl: string }>>([]);
  const [selectedImageIdx, setSelectedImageIdx] = useState<Record<string, number>>({});
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [generatingAll, setGeneratingAll] = useState(false);

  const loadGroups = useCallback(async () => {
    try {
      const api = getDesktopApi();
      const [list, imgs] = await Promise.all([api.groups.list(), api.groups.listImages()]);
      setGroups(list);
      setImages(imgs);
    } finally {
      setLoading(false);
    }
  }, []);

  const getGroupImage = (groupId: string, groupIndex: number) => {
    if (images.length === 0) return null;
    const idx = selectedImageIdx[groupId] ?? groupIndex % images.length;
    return images[idx % images.length];
  };

  const handleCycleImage = (groupId: string, groupIndex: number) => {
    if (images.length <= 1) return;
    const current = selectedImageIdx[groupId] ?? groupIndex % images.length;
    setSelectedImageIdx((prev) => ({ ...prev, [groupId]: (current + 1) % images.length }));
  };

  const handleCopyImage = async (filePath: string) => {
    const api = getDesktopApi();
    const res = await api.groups.copyImage(filePath);
    onNotify(res.message);
  };

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setAdding(true);
    try {
      const api = getDesktopApi();
      let cleanUrl = url.trim();
      if (!/^https?:\/\//i.test(cleanUrl)) {
        cleanUrl = `https://${cleanUrl}`;
      }
      await api.groups.create({
        name: name.trim(),
        url: cleanUrl,
        area: area.trim(),
        notes: notes.trim(),
      });
      setName('');
      setUrl('');
      setArea('');
      setNotes('');
      await loadGroups();
      onNotify('Đã thêm nhóm Facebook vào danh sách đăng 1-Click!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể thêm nhóm. Kiểm tra lại đường dẫn URL.');
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteGroup = async (id: string) => {
    const api = getDesktopApi();
    await api.groups.delete(id);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await loadGroups();
    onNotify('Đã xóa nhóm khỏi danh sách.');
  };

  const handleGenerateOne = async (groupId: string) => {
    setBusyGroupId(groupId);
    try {
      const api = getDesktopApi();
      const res = await api.groups.generateVariant({ groupId, topic, style });
      const combined = [res.body.trim(), res.hashtags.trim()].filter(Boolean).join('\n\n');
      setDrafts((prev) => ({ ...prev, [groupId]: combined }));
      onNotify(`AI đã viết bài biến tấu độc nhất (${res.modelUsed})!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi khi AI tạo bài biến tấu.');
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleGenerateAll = async () => {
    if (groups.length === 0) {
      onNotify('Hãy thêm ít nhất 1 nhóm Facebook trước khi tạo bài nhé!');
      return;
    }
    setGeneratingAll(true);
    let successCount = 0;
    try {
      const api = getDesktopApi();
      for (const g of groups) {
        setBusyGroupId(g.id);
        try {
          const res = await api.groups.generateVariant({ groupId: g.id, topic, style });
          const combined = [res.body.trim(), res.hashtags.trim()].filter(Boolean).join('\n\n');
          setDrafts((prev) => ({ ...prev, [g.id]: combined }));
          successCount += 1;
        } catch {
          // Continue with next group
        }
      }
      onNotify(`AI đã viết xong ${successCount}/${groups.length} bài khác nhau hoàn toàn cho từng nhóm!`);
    } finally {
      setBusyGroupId(null);
      setGeneratingAll(false);
    }
  };

  const handleOpenAndCopy = async (group: TargetGroup) => {
    const content = drafts[group.id]?.trim() || '';
    const api = getDesktopApi();
    const res = await api.groups.openAndCopy(group.id, content);
    await loadGroups();
    onNotify(res.message);
  };

  const handleOpenImages = async () => {
    const api = getDesktopApi();
    const res = await api.groups.openImagesFolder();
    if (!res.ok) {
      onNotify('Không tìm thấy thư mục ảnh Bánh Giò.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Safety Banner */}
      <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-3.5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-zinc-300 leading-relaxed">
          <strong className="text-emerald-300">An toàn 100% — Không lo khóa nick / bóp tương tác:</strong>{' '}
          AI tự động viết <strong className="text-zinc-100">nội dung biến tấu khác nhau hoàn toàn cho từng nhóm</strong> (kèm sẵn SĐT đặt bánh). Bạn chỉ cần bấm{' '}
          <strong className="text-zinc-100">"Copy bài &amp; Mở nhóm"</strong> → bấm <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200">Ctrl + V</kbd> → chọn ảnh/video Bánh Giò → Đăng!
        </div>
      </div>

      {/* Topic & Batch AI Generator */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            1. Chủ đề &amp; Phong cách AI viết biến tấu cho từng nhóm
          </h2>
          <button
            type="button"
            onClick={() => void handleOpenImages()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1e2129] hover:bg-[#262a34] border border-zinc-700/80 text-xs text-zinc-200 transition-colors"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            Mở thư mục ảnh Bánh Giò
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6">
            <label className="block text-[11px] text-zinc-400 mb-1">Chủ đề hôm nay</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
              placeholder="VD: Bánh Giò Nóng mới ra lò sáng nay, giao tận nơi..."
            />
          </div>
          <div className="lg:col-span-3">
            <label className="block text-[11px] text-zinc-400 mb-1">Phong cách bài đăng</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as typeof style)}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
            >
              <option value="local_market">Gần gũi chợ cư dân / khu vực</option>
              <option value="review">Chia sẻ chân thật (không sặc mùi QC)</option>
              <option value="promo">Ưu đãi combo / freeship</option>
              <option value="video_script">Caption + Kịch bản kèm Video ngắn</option>
            </select>
          </div>
          <div className="lg:col-span-3 flex items-end">
            <button
              type="button"
              disabled={generatingAll || groups.length === 0}
              onClick={() => void handleGenerateAll()}
              className="w-full py-2 px-3 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              {generatingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {generatingAll ? 'Đang viết cho các nhóm...' : `AI viết cho cả ${groups.length} nhóm`}
            </button>
          </div>
        </div>
      </section>

      {/* Add Group Form */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-zinc-100 mb-3 flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-400" />
          2. Thêm nhóm Facebook bán đồ ăn / chợ cư dân bạn đã tham gia
        </h2>
        <form onSubmit={(e) => void handleAddGroup(e)} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên nhóm (VD: Hội Ăn Vặt Sa Đéc)"
            className="md:col-span-3 bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
          />
          <input
            type="text"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Link nhóm (https://www.facebook.com/groups/...)"
            className="md:col-span-4 bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
          />
          <input
            type="text"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Khu vực (VD: Sa Đéc, Đồng Tháp)"
            className="md:col-span-2 bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ghi chú (giờ đăng, nội quy)"
            className="md:col-span-2 bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-zinc-600"
          />
          <button
            type="submit"
            disabled={adding}
            className="md:col-span-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
          >
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Thêm
          </button>
        </form>
      </section>

      {/* Saved Groups List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">
            3. Danh sách nhóm của bạn ({groups.length} nhóm)
          </h2>
        </div>

        {loading ? (
          <div className="text-xs text-zinc-400 py-8 text-center">Đang tải danh sách nhóm...</div>
        ) : groups.length === 0 ? (
          <div className="bg-[#16181d] border border-dashed border-zinc-800 rounded-xl py-10 px-6 text-center space-y-2">
            <Users className="w-8 h-8 text-zinc-600 mx-auto" />
            <div className="text-sm font-medium text-zinc-300">Chưa có nhóm Facebook nào được lưu</div>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Hãy copy đường dẫn các nhóm chợ cư dân, hội ăn vặt, hội ẩm thực quanh khu vực bạn dán vào ô phía trên. AI sẽ tự tạo bài riêng không trùng lặp cho từng nhóm!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
            {groups.map((g, gIdx) => {
              const isBusy = busyGroupId === g.id;
              const draft = drafts[g.id] ?? '';
              const assignedImg = getGroupImage(g.id, gIdx);
              return (
                <div
                  key={g.id}
                  className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-100 truncate">{g.name}</div>
                      <div className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-2 mt-0.5">
                        {g.area && <span className="text-sky-400">{g.area}</span>}
                        <span>• Đã đăng: <strong className="text-zinc-200">{g.postCount}</strong> lần</span>
                        {g.lastPostedAt && <span>• Lần cuối: {formatRelativeTime(g.lastPostedAt)}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleOpenAndCopy(g)}
                        className="text-[11px] text-sky-400/80 hover:text-sky-300 hover:underline truncate mt-0.5 text-left block max-w-full"
                        title="Bấm để mở thẳng nhóm Facebook này"
                      >
                        {g.url}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteGroup(g.id)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                      title="Xóa nhóm"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Assigned rotating product image + 1-click Copy Image */}
                  {assignedImg && (
                    <div className="flex items-center gap-3 p-2 rounded-lg bg-[#1c1f26] border border-zinc-800/90">
                      <img
                        src={assignedImg.dataUrl}
                        alt={assignedImg.name}
                        className="w-14 h-14 rounded-lg object-cover shrink-0 border border-zinc-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-zinc-200 truncate">
                          Ảnh kèm bài: {assignedImg.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 mt-0.5">
                          Bấm "Copy Ảnh" rồi Ctrl+V thẳng vào bài đăng Facebook
                        </div>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyImage(assignedImg.filePath)}
                            className="px-2.5 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <ImageIcon className="w-3 h-3" /> Copy Ảnh
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCycleImage(g.id, gIdx)}
                            className="px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px] inline-flex items-center gap-1"
                          >
                            <Shuffle className="w-3 h-3" /> Đổi ảnh khác
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={5}
                    spellCheck={false}
                    value={draft}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [g.id]: e.target.value }))}
                    placeholder='Bấm "AI viết bài riêng" để AI tạo nội dung độc nhất cho nhóm này (không trùng với nhóm khác)...'
                    className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg p-3 text-xs text-zinc-200 leading-relaxed resize-y focus:outline-none focus:border-zinc-600"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isBusy || generatingAll}
                      onClick={() => void handleGenerateOne(g.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#20232b] hover:bg-[#2a2e38] border border-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      {draft ? 'AI viết lại bài khác' : 'AI viết bài riêng'}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOpenAndCopy(g)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {draft.trim() ? 'Copy bài & Mở nhóm' : 'Mở nhóm Facebook'}
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
