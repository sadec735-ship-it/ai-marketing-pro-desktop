import { shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AdsAccountSummary,
  AdsCampaignItem,
  AdsDatePreset,
  AdsOverviewResult,
  CreateAdsCampaignInput,
  LaunchFullAdInput,
  SaveAdsConfigInput,
} from '../../shared/types';
import { LocalDatabase } from './database';
import { SecretStore } from './secretStore';
import { GeminiService } from './geminiService';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
const DEFAULT_AD_ACCOUNT_ID = '161933407599246';

function normalizeAdAccountId(raw: string): string {
  return raw.trim().replace(/^act_/i, '').replace(/\s+/g, '');
}

function parseMetaAmount(raw: unknown, currency: string): number {
  const num = Number(raw ?? 0);
  if (!Number.isFinite(num)) return 0;
  // VND, JPY, KRW are zero-decimal currencies in Meta Marketing API; USD/EUR are in cents
  const zeroDecimal = new Set(['VND', 'JPY', 'KRW', 'CLP', 'ISK', 'PYG', 'TWD']);
  return zeroDecimal.has(currency.toUpperCase()) ? Math.round(num) : Math.round(num / 100);
}

function extractResultsFromActions(
  actions?: Array<{ action_type?: string; value?: string }>,
  fallbackClicks = 0
): number {
  if (!Array.isArray(actions) || actions.length === 0) return fallbackClicks;
  const priority = [
    'onsite_conversion.messaging_conversation_started_7d',
    'onsite_conversion.total_messaging_connection',
    'onsite_conversion.messaging_first_reply',
    'post_engagement',
    'link_click',
  ];
  for (const key of priority) {
    const found = actions.find((a) => a.action_type === key);
    if (found && Number(found.value) > 0) {
      return Math.round(Number(found.value));
    }
  }
  return fallbackClicks;
}

export class AdsService {
  constructor(
    private db: LocalDatabase,
    private secretStore: SecretStore,
    private gemini: GeminiService
  ) {}

  public getConfig(): { adAccountId: string; hasToken: boolean; tokenPreview: string } {
    const savedId = this.db.getSetting('metaAdAccountId') || DEFAULT_AD_ACCOUNT_ID;
    const hasToken = Boolean(this.secretStore.getSecret('meta_ads_token'));
    return {
      adAccountId: normalizeAdAccountId(savedId),
      hasToken,
      tokenPreview: this.secretStore.getMaskedPreview('meta_ads_token'),
    };
  }

  public saveConfig(input: SaveAdsConfigInput): {
    ok: boolean;
    adAccountId: string;
    hasToken: boolean;
    tokenPreview: string;
    message: string;
  } {
    const cleanId = normalizeAdAccountId(input.adAccountId || DEFAULT_AD_ACCOUNT_ID);
    this.db.setSetting('metaAdAccountId', cleanId);
    if (input.accessToken && input.accessToken.trim()) {
      this.secretStore.setSecret('meta_ads_token', input.accessToken.trim());
    }
    this.db.logActivity('Lưu cấu hình Facebook Ads', `Tài khoản QC: act_${cleanId}`, 'facebook', 'info');
    const cfg = this.getConfig();
    return {
      ok: true,
      ...cfg,
      message: `Đã lưu cấu hình Tài khoản Quảng cáo (act_${cleanId}) an toàn bằng mã hóa DPAPI!`,
    };
  }

  private buildEmptyAccount(adAccountId: string): AdsAccountSummary {
    const hasToken = Boolean(this.secretStore.getSecret('meta_ads_token'));
    return {
      adAccountId,
      accountName: '',
      currency: 'VND',
      accountStatus: null,
      amountSpent: 0,
      balance: 0,
      spendCap: 0,
      hasToken,
      tokenPreview: this.secretStore.getMaskedPreview('meta_ads_token'),
      connected: false,
      lastSyncedAt: null,
    };
  }

  public async fetchOverview(datePreset: AdsDatePreset = 'last_7d'): Promise<AdsOverviewResult> {
    const cfg = this.getConfig();
    const adAccountId = cfg.adAccountId;
    const token = this.secretStore.getSecret('meta_ads_token');

    const emptyTotals = {
      totalCampaigns: 0,
      activeCampaigns: 0,
      pausedCampaigns: 0,
      totalSpend: 0,
      totalResults: 0,
      totalReach: 0,
      totalImpressions: 0,
      avgCostPerResult: 0,
    };

    if (!adAccountId || !token) {
      return {
        ok: false,
        message: 'Chưa nhập Token Ads (quyền ads_management & ads_read). Bấm "Cấu hình Token Ads" để kết nối tài khoản quảng cáo thật!',
        account: this.buildEmptyAccount(adAccountId),
        campaigns: [],
        totals: emptyTotals,
      };
    }

    try {
      // 1. Fetch real Ad Account info (name, currency, balance, amount_spent, spend_cap)
      const accUrl = `${GRAPH_API_BASE}/act_${encodeURIComponent(adAccountId)}?fields=id,name,currency,account_status,amount_spent,balance,spend_cap&access_token=${encodeURIComponent(token)}`;
      const accRes = await fetch(accUrl);
      const accData = (await accRes.json()) as {
        id?: string;
        name?: string;
        currency?: string;
        account_status?: number;
        amount_spent?: string;
        balance?: string;
        spend_cap?: string;
        error?: { message?: string };
      };

      if (!accRes.ok || accData.error) {
        const errMsg = accData.error?.message || `HTTP ${accRes.status}`;
        return {
          ok: false,
          message: `Lỗi Meta Marketing API: ${errMsg}`,
          account: this.buildEmptyAccount(adAccountId),
          campaigns: [],
          totals: emptyTotals,
        };
      }

      const currency = accData.currency || 'VND';
      const account: AdsAccountSummary = {
        adAccountId,
        accountName: accData.name || `Tài khoản ${adAccountId}`,
        currency,
        accountStatus: typeof accData.account_status === 'number' ? accData.account_status : null,
        amountSpent: parseMetaAmount(accData.amount_spent, currency),
        balance: parseMetaAmount(accData.balance, currency),
        spendCap: parseMetaAmount(accData.spend_cap, currency),
        hasToken: true,
        tokenPreview: cfg.tokenPreview,
        connected: true,
        lastSyncedAt: new Date().toISOString(),
      };

      // 2. Fetch real Campaigns & real Insights for the chosen date preset
      const fields = `id,name,objective,status,effective_status,daily_budget,lifetime_budget,created_time,insights.date_preset(${datePreset}){spend,impressions,reach,clicks,actions}`;
      const campUrl = `${GRAPH_API_BASE}/act_${encodeURIComponent(adAccountId)}/campaigns?fields=${encodeURIComponent(fields)}&limit=50&access_token=${encodeURIComponent(token)}`;
      const campRes = await fetch(campUrl);
      const campJson = (await campRes.json()) as {
        data?: Array<{
          id: string;
          name?: string;
          objective?: string;
          status?: string;
          effective_status?: string;
          daily_budget?: string;
          lifetime_budget?: string;
          created_time?: string;
          insights?: {
            data?: Array<{
              spend?: string;
              impressions?: string;
              reach?: string;
              clicks?: string;
              actions?: Array<{ action_type?: string; value?: string }>;
            }>;
          };
        }>;
        error?: { message?: string };
      };

      const campaigns: AdsCampaignItem[] = [];
      if (campRes.ok && Array.isArray(campJson.data)) {
        for (const c of campJson.data) {
          const ins = c.insights?.data?.[0];
          const spend = Math.round(Number(ins?.spend ?? 0));
          const impressions = Math.round(Number(ins?.impressions ?? 0));
          const reach = Math.round(Number(ins?.reach ?? 0));
          const clicks = Math.round(Number(ins?.clicks ?? 0));
          const results = extractResultsFromActions(ins?.actions, clicks);
          const costPerResult = results > 0 ? Math.round(spend / results) : 0;

          campaigns.push({
            id: c.id,
            name: c.name || `Chiến dịch ${c.id}`,
            objective: c.objective || 'OUTCOME_ENGAGEMENT',
            status: c.status || 'PAUSED',
            effectiveStatus: c.effective_status || c.status || 'PAUSED',
            dailyBudget: parseMetaAmount(c.daily_budget, currency),
            lifetimeBudget: parseMetaAmount(c.lifetime_budget, currency),
            spend,
            impressions,
            reach,
            clicks,
            results,
            costPerResult,
            createdTime: c.created_time ?? null,
          });
        }
      }

      const activeCampaigns = campaigns.filter((c) => c.effectiveStatus === 'ACTIVE' || c.status === 'ACTIVE').length;
      const pausedCampaigns = campaigns.filter((c) => c.status === 'PAUSED' || c.effectiveStatus === 'PAUSED').length;
      const totalSpend = campaigns.reduce((s, c) => s + c.spend, 0);
      const totalResults = campaigns.reduce((s, c) => s + c.results, 0);
      const totalReach = campaigns.reduce((s, c) => s + c.reach, 0);
      const totalImpressions = campaigns.reduce((s, c) => s + c.impressions, 0);
      const avgCostPerResult = totalResults > 0 ? Math.round(totalSpend / totalResults) : 0;

      return {
        ok: true,
        message: `Đã đồng bộ thật từ tài khoản QC "${account.accountName}" (${campaigns.length} chiến dịch).`,
        account,
        campaigns,
        totals: {
          totalCampaigns: campaigns.length,
          activeCampaigns,
          pausedCampaigns,
          totalSpend,
          totalResults,
          totalReach,
          totalImpressions,
          avgCostPerResult,
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi mạng khi gọi Meta Marketing API';
      return {
        ok: false,
        message: msg,
        account: this.buildEmptyAccount(adAccountId),
        campaigns: [],
        totals: emptyTotals,
      };
    }
  }

  public async toggleCampaign(
    campaignId: string,
    nextStatus: 'ACTIVE' | 'PAUSED'
  ): Promise<{ ok: boolean; message: string }> {
    const token = this.secretStore.getSecret('meta_ads_token');
    if (!token) {
      return { ok: false, message: 'Chưa cấu hình Token Ads.' };
    }
    try {
      const params = new URLSearchParams();
      params.set('access_token', token);
      params.set('status', nextStatus);

      const res = await fetch(`${GRAPH_API_BASE}/${encodeURIComponent(campaignId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || data.error) {
        return { ok: false, message: `Meta API báo lỗi: ${data.error?.message || `HTTP ${res.status}`}` };
      }

      const label = nextStatus === 'ACTIVE' ? 'Đã BẬT chạy lại chiến dịch' : 'Đã TẠM DỪNG chiến dịch';
      this.db.logActivity(label, `Campaign ID: ${campaignId}`, 'facebook', 'success');
      return { ok: true, message: `${label} thành công!` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Lỗi kết nối Meta API' };
    }
  }

  public async createCampaign(
    input: CreateAdsCampaignInput
  ): Promise<{ ok: boolean; campaignId?: string; message: string }> {
    const cfg = this.getConfig();
    const token = this.secretStore.getSecret('meta_ads_token');
    if (!cfg.adAccountId || !token) {
      return { ok: false, message: 'Chưa cấu hình Ad Account ID hoặc Token Ads.' };
    }
    try {
      const params = new URLSearchParams();
      params.set('access_token', token);
      params.set('name', input.name.trim());
      params.set('objective', input.objective);
      params.set('status', input.status);
      params.set('special_ad_categories', '[]');
      if (input.dailyBudgetVnd >= 25000) {
        params.set('daily_budget', String(Math.round(input.dailyBudgetVnd)));
        params.set('bid_strategy', 'LOWEST_COST_WITHOUT_CAP');
      }

      const res = await fetch(`${GRAPH_API_BASE}/act_${encodeURIComponent(cfg.adAccountId)}/campaigns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      const data = (await res.json()) as { id?: string; error?: { message?: string } };
      if (!res.ok || data.error || !data.id) {
        return {
          ok: false,
          message: `Không tạo được chiến dịch: ${data.error?.message || `HTTP ${res.status}`}`,
        };
      }

      this.db.logActivity(
        'Tạo chiến dịch Facebook Ads mới',
        `"${input.name.trim()}" · ID: ${data.id} · Ngân sách: ${input.dailyBudgetVnd.toLocaleString('vi-VN')}đ/ngày`,
        'facebook',
        'success'
      );
      return {
        ok: true,
        campaignId: data.id,
        message: `Đã tạo chiến dịch thật "${input.name.trim()}" (ID: ${data.id}) thành công!`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Lỗi tạo chiến dịch Meta Ads' };
    }
  }

  public async openBilling(): Promise<{ ok: boolean }> {
    const cfg = this.getConfig();
    const url = cfg.adAccountId
      ? `https://business.facebook.com/billing_hub/payment_settings?asset_id=${encodeURIComponent(cfg.adAccountId)}`
      : 'https://business.facebook.com/billing_hub/payment_settings';
    await shell.openExternal(url);
    return { ok: true };
  }

  public async openAdsManager(): Promise<{ ok: boolean }> {
    const cfg = this.getConfig();
    const url = cfg.adAccountId
      ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${encodeURIComponent(cfg.adAccountId)}`
      : 'https://adsmanager.facebook.com/adsmanager/manage/campaigns';
    await shell.openExternal(url);
    return { ok: true };
  }

  public async analyzeWithAi(datePreset: AdsDatePreset = 'last_7d'): Promise<{ ok: boolean; advice: string }> {
    const ov = await this.fetchOverview(datePreset);
    if (!ov.ok) {
      return { ok: false, advice: ov.message };
    }
    const summaryLines =
      ov.campaigns.length === 0
        ? 'Hiện chưa có chiến dịch nào trong khoảng thời gian này.'
        : ov.campaigns
            .map(
              (c) =>
                `- ${c.name} | Trạng thái: ${c.effectiveStatus} | Ngân sách: ${c.dailyBudget.toLocaleString('vi-VN')}đ/ngày | Chi tiêu: ${c.spend.toLocaleString('vi-VN')}đ | Tiếp cận: ${c.reach} | Kết quả: ${c.results} | Chi phí/KQ: ${c.costPerResult.toLocaleString('vi-VN')}đ`
            )
            .join('\n');

    const res = await this.gemini.generateContent({
      agentId: 'performance-analyst',
      platform: 'facebook',
      format: 'facebook_post',
      topic: `Phân tích hiệu quả quảng cáo Facebook Ads thật của bếp Bánh Nhà Làm (Sa Đéc) trong kỳ ${datePreset} và đề xuất 3 hành động tối ưu cụ thể`,
      extraNotes: `Số liệu thật từ Meta Marketing API:\nTổng chi tiêu: ${ov.totals.totalSpend.toLocaleString('vi-VN')}đ | Tổng kết quả: ${ov.totals.totalResults} | Chi phí TB/KQ: ${ov.totals.avgCostPerResult.toLocaleString('vi-VN')}đ.\nDanh sách chiến dịch:\n${summaryLines}\nChỉ phân tích ngắn gọn, thực tế, không viết bài bán hàng.`,
    });

    return { ok: true, advice: res.body };
  }

  public async generateAdCopy(topic?: string): Promise<{
    ok: boolean;
    primaryText: string;
    headline: string;
    message?: string;
  }> {
    const res = await this.gemini.generateContent({
      agentId: 'social-writer',
      platform: 'facebook',
      format: 'promo_post',
      topic:
        topic?.trim() ||
        'Bài chạy quảng cáo Facebook Ads Tin nhắn cho Bánh Giò Nóng Sa Đéc (Bánh Mặn 2 Trứng Cút 20k, Bánh Chay 15k, Combo 5 bánh 100k Freeship nội ô Sa Đéc, bán tại đối diện bánh mì Hồng Ngọc Chợ Sa Đéc 14h–18h30 trừ Chủ Nhật)',
      extraNotes:
        'Viết cực kỳ thu hút trong 2 dòng đầu để khách bấm nút Gửi tin nhắn đặt ngay. Ngắn gọn, có gạch đầu dòng rõ giá 20k/15k, Freeship từ 5 bánh, địa chỉ đối diện bánh mì Hồng Ngọc (Chợ Sa Đéc), Hotline/Zalo 0765361431 và website https://banhgionhalam.com.',
    });

    return {
      ok: true,
      primaryText: res.body,
      headline: res.title.slice(0, 60) || 'Bánh Giò Nóng 2 Trứng Cút - Giao Nóng Sa Đéc',
    };
  }

  private resolveDefaultAdImage(): string | null {
    const candidates = [
      path.join(process.cwd(), 'cloud-autopilot', 'images', 'banh-gio-10.jpg'),
      path.join(process.cwd(), 'cloud-autopilot', 'images', 'banh-gio-1.jpg'),
      path.join(__dirname, '..', '..', '..', 'cloud-autopilot', 'images', 'banh-gio-10.jpg'),
      path.join(__dirname, '..', '..', '..', 'docs', 'assets', 'og-share.jpg'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  public async launchFullAd(input: LaunchFullAdInput): Promise<{
    ok: boolean;
    campaignId?: string;
    adSetId?: string;
    adId?: string;
    message: string;
  }> {
    const cfg = this.getConfig();
    const token = this.secretStore.getSecret('meta_ads_token');
    const settings = this.db.getSettings();
    const pageId = settings.facebookPageId.trim() || '1879155952414011';

    if (!cfg.adAccountId || !token) {
      return { ok: false, message: 'Chưa cấu hình Ad Account ID hoặc Token Ads.' };
    }

    const imageFile =
      input.imagePath && fs.existsSync(input.imagePath) ? input.imagePath : this.resolveDefaultAdImage();
    if (!imageFile) {
      return { ok: false, message: 'Chưa chọn ảnh quảng cáo. Hãy bấm "Chọn ảnh từ máy".' };
    }

    const actId = `act_${encodeURIComponent(cfg.adAccountId)}`;

    try {
      // 1. Upload Ad Image -> image_hash
      const imgBuf = fs.readFileSync(imageFile);
      const ext = path.extname(imageFile).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
      const imgForm = new FormData();
      imgForm.append('access_token', token);
      imgForm.append('filename', new Blob([imgBuf], { type: mime }), path.basename(imageFile));

      const imgRes = await fetch(`${GRAPH_API_BASE}/${actId}/adimages`, {
        method: 'POST',
        body: imgForm,
      });
      const imgJson = (await imgRes.json()) as {
        images?: Record<string, { hash?: string }>;
        error?: { message?: string };
      };
      const imageHash = imgJson.images ? Object.values(imgJson.images)[0]?.hash : undefined;
      if (!imgRes.ok || imgJson.error || !imageHash) {
        return {
          ok: false,
          message: `Bước 1 (Tải ảnh lên Meta) thất bại: ${imgJson.error?.message || `HTTP ${imgRes.status}`}`,
        };
      }

      const isAwareness = input.goal === 'awareness';

      // 2. Create Campaign (Level 1)
      const campParams = new URLSearchParams();
      campParams.set('access_token', token);
      campParams.set('name', input.campaignName.trim());
      campParams.set('objective', isAwareness ? 'OUTCOME_AWARENESS' : 'OUTCOME_ENGAGEMENT');
      campParams.set('status', input.status);
      campParams.set('special_ad_categories', '[]');
      campParams.set('is_adset_budget_sharing_enabled', 'false');

      const campRes = await fetch(`${GRAPH_API_BASE}/${actId}/campaigns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: campParams.toString(),
      });
      const campJson = (await campRes.json()) as { id?: string; error?: { message?: string } };
      if (!campRes.ok || campJson.error || !campJson.id) {
        return {
          ok: false,
          message: `Bước 2 (Tạo Chiến dịch) thất bại: ${campJson.error?.message || `HTTP ${campRes.status}`}`,
        };
      }
      const campaignId = campJson.id;

      // 3. Create Ad Set (Level 2 - Sa Dec pin at Cho Sa Dec / Banh Mi Hong Ngoc + radius + Messenger destination)
      const targeting = {
        geo_locations: {
          custom_locations: [
            {
              latitude: 10.2915,
              longitude: 105.7672,
              radius: Math.max(2, Math.min(50, Math.round(input.radiusKm || 7))),
              distance_unit: 'kilometer',
            },
          ],
        },
        age_min: Math.max(18, Math.min(65, input.ageMin || 18)),
        age_max: Math.max(18, Math.min(65, input.ageMax || 55)),
      };

      const adSetParams = new URLSearchParams();
      adSetParams.set('access_token', token);
      adSetParams.set(
        'name',
        isAwareness
          ? `Nhóm QC Sa Đéc (${input.radiusKm}km) - Nhận biết`
          : `Nhóm QC Sa Đéc (${input.radiusKm}km) - Messenger`
      );
      adSetParams.set('campaign_id', campaignId);
      adSetParams.set('daily_budget', String(Math.max(25000, Math.round(input.dailyBudgetVnd || 30000))));
      adSetParams.set('billing_event', 'IMPRESSIONS');
      adSetParams.set('optimization_goal', isAwareness ? 'REACH' : 'CONVERSATIONS');
      if (!isAwareness) {
        adSetParams.set('destination_type', 'MESSENGER');
      }
      adSetParams.set('bid_strategy', 'LOWEST_COST_WITHOUT_CAP');
      adSetParams.set('promoted_object', JSON.stringify({ page_id: pageId }));
      adSetParams.set('targeting', JSON.stringify(targeting));
      adSetParams.set('status', input.status);

      const adSetRes = await fetch(`${GRAPH_API_BASE}/${actId}/adsets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: adSetParams.toString(),
      });
      const adSetJson = (await adSetRes.json()) as { id?: string; error?: { message?: string; error_user_msg?: string } };
      if (!adSetRes.ok || adSetJson.error || !adSetJson.id) {
        return {
          ok: false,
          campaignId,
          message: `Bước 3 (Tạo Nhóm QC Sa Đéc) thất bại: ${adSetJson.error?.error_user_msg || adSetJson.error?.message || `HTTP ${adSetRes.status}`}`,
        };
      }
      const adSetId = adSetJson.id;

      // 4. Create Ad Creative (Messenger Send Message CTA or Awareness Learn More CTA + uploaded photo)
      const objectStorySpec = {
        page_id: pageId,
        link_data: {
          image_hash: imageHash,
          link: 'https://banhgionhalam.com',
          message: input.primaryText.trim(),
          name: input.headline.trim() || 'Bánh Giò Nóng 2 Trứng Cút - Giao Nóng Sa Đéc',
          description: isAwareness
            ? 'Xem thực đơn & đặt nóng tại banhgionhalam.com · Zalo 0765361431'
            : 'Nhắn tin đặt ngay · Hotline/Zalo 0765361431',
          call_to_action: isAwareness
            ? {
                type: 'LEARN_MORE',
                value: { link: 'https://banhgionhalam.com' },
              }
            : {
                type: 'MESSAGE_PAGE',
                value: { app_destination: 'MESSENGER' },
              },
        },
      };

      const creativeParams = new URLSearchParams();
      creativeParams.set('access_token', token);
      creativeParams.set('name', `Creative - ${input.campaignName.trim()}`);
      creativeParams.set('object_story_spec', JSON.stringify(objectStorySpec));

      const creativeRes = await fetch(`${GRAPH_API_BASE}/${actId}/adcreatives`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: creativeParams.toString(),
      });
      const creativeJson = (await creativeRes.json()) as { id?: string; error?: { message?: string; error_user_msg?: string } };
      if (!creativeRes.ok || creativeJson.error || !creativeJson.id) {
        return {
          ok: false,
          campaignId,
          adSetId,
          message: `Bước 4 (Tạo Nội dung Quảng cáo) thất bại: ${creativeJson.error?.error_user_msg || creativeJson.error?.message || `HTTP ${creativeRes.status}`}`,
        };
      }

      // 5. Create Ad (Level 3)
      const adParams = new URLSearchParams();
      adParams.set('access_token', token);
      adParams.set('name', `QC - ${input.campaignName.trim()}`);
      adParams.set('adset_id', adSetId);
      adParams.set('creative', JSON.stringify({ creative_id: creativeJson.id }));
      adParams.set('status', input.status);

      const adRes = await fetch(`${GRAPH_API_BASE}/${actId}/ads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: adParams.toString(),
      });
      const adJson = (await adRes.json()) as { id?: string; error?: { message?: string; error_user_msg?: string } };
      if (!adRes.ok || adJson.error || !adJson.id) {
        return {
          ok: false,
          campaignId,
          adSetId,
          message: `Bước 5 (Tạo Quảng cáo) thất bại: ${adJson.error?.error_user_msg || adJson.error?.message || `HTTP ${adRes.status}`}`,
        };
      }

      this.db.logActivity(
        'Tạo & Chạy Quảng cáo Full 3 Cấp thành công',
        `"${input.campaignName.trim()}" · ${input.dailyBudgetVnd.toLocaleString('vi-VN')}đ/ngày · Bán kính ${input.radiusKm}km Sa Đéc`,
        'facebook',
        'success'
      );

      return {
        ok: true,
        campaignId,
        adSetId,
        adId: adJson.id,
        message:
          input.status === 'ACTIVE'
            ? `🎉 Đã tạo FULL 3 cấp và gửi Meta xét duyệt chạy ngay (Campaign ID: ${campaignId})!`
            : `✅ Đã tạo FULL 3 cấp (Chế độ Tạm dừng an toàn, ID: ${campaignId}) — bấm "Chạy tiếp" bất cứ lúc nào!`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Lỗi mạng khi tạo Quảng cáo Full 3 cấp',
      };
    }
  }
}
