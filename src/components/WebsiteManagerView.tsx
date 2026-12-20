import React, { useEffect, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Film,
  Globe,
  ImagePlus,
  Loader2,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react';
import type { WebsiteConfig, WebsiteGalleryItem, WebsiteMenuItem } from '../../shared/types';
import { getDesktopApi } from '../lib/api';

const IMAGE_OPTIONS = [
  { label: 'Bánh giò cắt đôi 2 trứng cút (banh-gio-1)', value: './assets/banh-gio-1.webp' },
  { label: 'Bánh giò gói lá chuối (banh-gio-2)', value: './assets/banh-gio-2.webp' },
  { label: 'Bánh giò đặc biệt (banh-gio-8)', value: './assets/banh-gio-8.webp' },
  { label: 'Bánh giò hấp nóng (banh-gio-9)', value: './assets/banh-gio-9.webp' },
  { label: 'Combo 5 bánh (banh-gio-10)', value: './assets/banh-gio-10.webp' },
  { label: 'Combo 10 bánh (banh-gio-11)', value: './assets/banh-gio-11.webp' },
];

export function WebsiteManagerView({ onNotify }: { onNotify: (msg: string) => void }) {
  const [config, setConfig] = useState<WebsiteConfig | null>(null);
  const [liveUrl, setLiveUrl] = useState('');
  const [assets, setAssets] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickingVideo, setPickingVideo] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const api = getDesktopApi();
        const res = await api.website.getConfig();
        setConfig(res.config);
        setLiveUrl(res.liveUrl);
        setAssets(res.assets ?? []);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Không thể đọc cấu hình Website.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [onNotify]);

  const handlePickImage = async (idx: number) => {
    const api = getDesktopApi();
    const res = await api.website.pickImage();
    if (res.ok && res.imagePath) {
      updateItem(idx, { image: res.imagePath });
      setAssets((prev) => (prev.includes(res.imagePath!) ? prev : [...prev, res.imagePath!]));
      if (res.message) onNotify(res.message);
    }
  };

  const updateGalleryItem = (idx: number, patch: Partial<WebsiteGalleryItem>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const gallery = [...(prev.gallery ?? [])];
      gallery[idx] = { ...gallery[idx], ...patch };
      return { ...prev, gallery };
    });
  };

  const addGalleryItem = () => {
    setConfig((prev) => {
      if (!prev) return prev;
      const next: WebsiteGalleryItem = {
        id: `gal-${Date.now().toString().slice(-5)}`,
        image: './assets/banh-gio-1.jpg',
        caption: 'Bánh giò nóng mới ra lò tại bếp Bánh Nhà Làm',
      };
      return { ...prev, gallery: [...(prev.gallery ?? []), next] };
    });
  };

  const removeGalleryItem = (idx: number) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return { ...prev, gallery: (prev.gallery ?? []).filter((_, i) => i !== idx) };
    });
  };

  const handlePickGalleryImage = async (idx: number) => {
    const api = getDesktopApi();
    const res = await api.website.pickImage();
    if (res.ok && res.imagePath) {
      updateGalleryItem(idx, { image: res.imagePath });
      setAssets((prev) => (prev.includes(res.imagePath!) ? prev : [...prev, res.imagePath!]));
      if (res.message) onNotify(res.message);
    }
  };

  const updateVideo = (patch: Partial<NonNullable<WebsiteConfig['video']>>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const base = prev.video ?? {
        enabled: false,
        title: 'Quy Trình Gói & Hấp Bánh Giò Nóng Tại Bếp',
        subtitle: 'Gói tay lá chuối tươi, nhân thịt băm nấm mèo xào nóng hổi, hấp mới mỗi ngày!',
        url: '',
        poster: './assets/banh-gio-10.webp',
      };
      return { ...prev, video: { ...base, ...patch } };
    });
  };

  const handlePickVideo = async () => {
    setPickingVideo(true);
    try {
      const api = getDesktopApi();
      const res = await api.website.pickVideo();
      if (res.ok && res.videoPath) {
        updateVideo({ url: res.videoPath, enabled: true });
        if (res.message) onNotify(res.message);
      }
    } finally {
      setPickingVideo(false);
    }
  };

  const updateItem = (idx: number, patch: Partial<WebsiteMenuItem>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const items = [...prev.items];
      items[idx] = { ...items[idx], ...patch };
      return { ...prev, items };
    });
  };

  const addItem = () => {
    setConfig((prev) => {
      if (!prev) return prev;
      const next: WebsiteMenuItem = {
        id: `mon-${Date.now().toString().slice(-5)}`,
        name: 'Món bánh mới',
        price: 20000,
        badge: 'Mới',
        description: 'Bánh giò nóng thủ công gói lá chuối tươi...',
        image: './assets/banh-gio-1.jpg',
      };
      return { ...prev, items: [...prev.items, next] };
    });
  };

  const removeItem = (idx: number) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
  };

  const handleSaveAndPublish = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const api = getDesktopApi();
      const res = await api.website.saveAndPublish(config);
      onNotify(res.message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi khi cập nhật Website.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    const api = getDesktopApi();
    await api.website.copyUrl();
    onNotify('Đã copy link Website đặt hàng!');
  };

  const handleOpenLive = async () => {
    const api = getDesktopApi();
    await api.website.openLive();
  };

  if (loading || !config) {
    return <div className="text-xs text-zinc-400 py-8 text-center">Đang tải cấu hình Website...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Live Website Header Card */}
      <section className="bg-[#16181d] border border-emerald-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-zinc-100">
              Website đặt hàng Bánh Nhà Làm (GitHub Pages • Miễn phí 24/7)
            </div>
            <div className="text-xs text-emerald-400 font-mono truncate mt-0.5">{liveUrl}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="px-3 py-2 rounded-lg bg-[#1e2129] hover:bg-[#262a34] border border-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Copy link
          </button>
          <button
            type="button"
            onClick={() => void handleOpenLive()}
            className="px-3 py-2 rounded-lg bg-[#1e2129] hover:bg-[#262a34] border border-zinc-700 text-xs text-zinc-200 inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Mở Website thật
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAndPublish()}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
            {saving ? 'Đang đẩy lên Web...' : 'Lưu & Cập nhật lên Web'}
          </button>
        </div>
      </section>

      {/* Shop Info */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <h2 className="text-sm font-semibold text-zinc-100">Thông tin cửa hàng & Khuyến mãi hiển thị trên Website</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Số điện thoại / Zalo nhận đơn</label>
            <input
              type="text"
              value={config.phone}
              onChange={(e) =>
                setConfig({ ...config, phone: e.target.value, zaloUrl: `https://zalo.me/${e.target.value.replace(/\s+/g, '')}` })
              }
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-emerald-300 font-medium"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Giờ mở cửa</label>
            <input
              type="text"
              value={config.openHours}
              onChange={(e) => setConfig({ ...config, openHours: e.target.value })}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Khu vực giao hàng</label>
            <input
              type="text"
              value={config.area}
              onChange={(e) => setConfig({ ...config, area: e.target.value })}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Thanh thông báo khuyến mãi đầu trang</label>
            <input
              type="text"
              value={config.promoBanner}
              onChange={(e) => setConfig({ ...config, promoBanner: e.target.value })}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Chính sách giao hàng / Freeship</label>
            <input
              type="text"
              value={config.shippingNote}
              onChange={(e) => setConfig({ ...config, shippingNote: e.target.value })}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
        </div>
      </section>

      {/* Process Video Editor */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
              <Film className="w-4 h-4 text-amber-400" />
              Video Quy Trình Làm Bánh (hiển thị trực tiếp trên Website)
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Chọn video .mp4/.mov từ máy tính (App tự nén nhẹ ~3–6 MB, không làm chậm web) hoặc dán link YouTube / YouTube Shorts.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(config.video?.enabled)}
              onChange={(e) => updateVideo({ enabled: e.target.checked })}
              className="w-4 h-4 accent-emerald-500"
            />
            <span>Bật hiển thị trên Web</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Tiêu đề mục Video</label>
            <input
              type="text"
              value={config.video?.title ?? 'Quy Trình Gói & Hấp Bánh Giò Nóng Tại Bếp'}
              onChange={(e) => updateVideo({ title: e.target.value })}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Mô tả ngắn</label>
            <input
              type="text"
              value={config.video?.subtitle ?? 'Gói tay lá chuối tươi, nhân thịt băm nấm mèo xào nóng hổi, hấp mới mỗi ngày!'}
              onChange={(e) => updateVideo({ subtitle: e.target.value })}
              className="w-full bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-zinc-400 mb-1">File Video hoặc Link YouTube / YouTube Shorts</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={config.video?.url ?? ''}
              onChange={(e) => updateVideo({ url: e.target.value })}
              placeholder="Bấm 'Chọn video từ máy' hoặc dán link https://youtube.com/shorts/..."
              className="flex-1 min-w-[220px] bg-[#1c1f26] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-emerald-300 font-mono"
            />
            <button
              type="button"
              disabled={pickingVideo}
              onClick={() => void handlePickVideo()}
              className="px-3 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {pickingVideo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
              {pickingVideo ? 'Đang nén video...' : 'Chọn video từ máy'}
            </button>
          </div>
        </div>
      </section>

      {/* Menu Editor */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">Thực đơn & Bảng giá ({config.items.length} món)</h2>
          <button
            type="button"
            onClick={addItem}
            className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm món mới
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {config.items.map((item, idx) => (
            <div key={item.id} className="bg-[#1c1f26] border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) => updateItem(idx, { name: e.target.value })}
                  className="flex-1 bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-zinc-100"
                  placeholder="Tên món"
                />
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Xóa món"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    step={1000}
                    min={0}
                    value={item.price}
                    onChange={(e) => updateItem(idx, { price: Number(e.target.value) || 0 })}
                    className="w-full bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-amber-300 font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-zinc-500 mb-0.5">Nhãn nổi bật</label>
                  <input
                    type="text"
                    value={item.badge}
                    onChange={(e) => updateItem(idx, { badge: e.target.value })}
                    className="w-full bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                    placeholder="VD: Bán chạy nhất"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Ảnh món</label>
                <div className="flex items-center gap-2">
                  <select
                    value={item.image}
                    onChange={(e) => updateItem(idx, { image: e.target.value })}
                    className="flex-1 min-w-0 bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    {Array.from(new Set([...IMAGE_OPTIONS.map((o) => o.value), ...assets, item.image]))
                      .filter(Boolean)
                      .map((val) => {
                        const preset = IMAGE_OPTIONS.find((o) => o.value === val);
                        const label = preset ? preset.label : val.replace('./assets/', '');
                        return (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        );
                      })}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handlePickImage(idx)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
                    title="Tải ảnh mới từ máy tính của bạn"
                  >
                    <ImagePlus className="w-3.5 h-3.5" /> Chọn ảnh từ máy
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Mô tả ngắn</label>
                <textarea
                  rows={2}
                  value={item.description}
                  onChange={(e) => updateItem(idx, { description: e.target.value })}
                  className="w-full bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 resize-none"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
      {/* Gallery Editor ("Hình Ảnh Bánh Thật Tại Bếp") */}
      <section className="bg-[#16181d] border border-zinc-800/80 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Thư viện "Hình Ảnh Bánh Thật Tại Bếp" ({(config.gallery ?? []).length} ảnh)
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Thêm, xóa, đổi ảnh từ máy tính và viết mô tả hiển thị ngay dưới mỗi ảnh trên Website.
            </p>
          </div>
          <button
            type="button"
            onClick={addGalleryItem}
            className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm ảnh mới
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {(config.gallery ?? []).map((g, idx) => (
            <div key={g.id} className="bg-[#1c1f26] border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-300">Ảnh #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeGalleryItem(idx)}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10"
                  title="Xóa ảnh này"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={g.image}
                  onChange={(e) => updateGalleryItem(idx, { image: e.target.value })}
                  className="flex-1 min-w-0 bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  {Array.from(new Set([...IMAGE_OPTIONS.map((o) => o.value), ...assets, g.image]))
                    .filter(Boolean)
                    .map((val) => {
                      const preset = IMAGE_OPTIONS.find((o) => o.value === val);
                      const label = preset ? preset.label : val.replace('./assets/', '');
                      return (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      );
                    })}
                </select>
                <button
                  type="button"
                  onClick={() => void handlePickGalleryImage(idx)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Chọn ảnh từ máy
                </button>
              </div>

              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">Mô tả hiển thị dưới ảnh</label>
                <input
                  type="text"
                  value={g.caption}
                  onChange={(e) => updateGalleryItem(idx, { caption: e.target.value })}
                  placeholder="VD: Bánh giò nóng mới bóc lá chuối thơm lừng..."
                  className="w-full bg-[#14161b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
