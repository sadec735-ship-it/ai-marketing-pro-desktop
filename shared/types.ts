export type PostStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'rejected'
  | 'failed';

export type SocialPlatform = 'facebook' | 'tiktok' | 'instagram' | 'threads';

export type ContentFormat =
  | 'facebook_post'
  | 'video_script'
  | 'promo_post'
  | 'storytelling'
  | 'caption_short'
  | 'comment_reply';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-3.5-flash-lite';

export interface AiAgentDefinition {
  id: string;
  name: string;
  shortDesc: string;
  category: 'strategy' | 'creation' | 'distribution' | 'analytics';
  icon: string;
  status: 'ready' | 'busy';
  defaultFormat: ContentFormat;
  systemPrompt: string;
  samplePrompt: string;
}

export interface ContentPost {
  id: string;
  title: string;
  body: string;
  hashtags: string;
  platform: SocialPlatform;
  format: ContentFormat;
  status: PostStatus;
  agentId: string;
  agentName: string;
  imageUrl?: string | null;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  externalPostId?: string | null;
  publishMode?: 'live' | 'mock' | null;
  errorMessage?: string | null;
  reach: number;
  engagement: number;
  commentsCount: number;
  ordersEstimated: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  description: string;
  category: 'ai' | 'facebook' | 'approval' | 'schedule' | 'system';
  status: 'info' | 'success' | 'warning' | 'error';
  createdAt: string;
}

export interface ChannelSummary {
  platform: SocialPlatform;
  name: string;
  connected: boolean;
  mode: 'live' | 'mock' | 'coming_soon';
  pageName?: string;
  reach: number;
  metricLabel?: string;
  sparkline: number[];
}

export interface ReachPoint {
  date: string;
  reach: number;
  engagement: number;
}

export interface SyncLiveResult {
  ok: boolean;
  syncedPosts: number;
  followersCount: number | null;
  totalEngagement: number;
  totalComments: number;
  totalReach: number;
  message: string;
  lastSyncedAt: string;
}

export type AdsDatePreset = 'today' | 'last_7d' | 'last_14d' | 'last_30d' | 'maximum';

export interface AdsAccountSummary {
  adAccountId: string;
  accountName: string;
  currency: string;
  accountStatus: number | null;
  amountSpent: number;
  balance: number;
  spendCap: number;
  hasToken: boolean;
  tokenPreview: string;
  connected: boolean;
  lastSyncedAt: string | null;
}

export interface AdsCampaignItem {
  id: string;
  name: string;
  objective: string;
  status: string;
  effectiveStatus: string;
  dailyBudget: number;
  lifetimeBudget: number;
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  results: number;
  costPerResult: number;
  createdTime: string | null;
}

export interface AdsOverviewResult {
  ok: boolean;
  message: string;
  account: AdsAccountSummary;
  campaigns: AdsCampaignItem[];
  totals: {
    totalCampaigns: number;
    activeCampaigns: number;
    pausedCampaigns: number;
    totalSpend: number;
    totalResults: number;
    totalReach: number;
    totalImpressions: number;
    avgCostPerResult: number;
  };
}

export interface SaveAdsConfigInput {
  adAccountId: string;
  accessToken?: string;
}

export interface CreateAdsCampaignInput {
  name: string;
  objective: 'OUTCOME_ENGAGEMENT' | 'OUTCOME_TRAFFIC' | 'OUTCOME_AWARENESS';
  dailyBudgetVnd: number;
  status: 'PAUSED' | 'ACTIVE';
}

export interface LaunchFullAdInput {
  campaignName: string;
  goal?: 'messages' | 'awareness';
  dailyBudgetVnd: number;
  radiusKm: number;
  ageMin: number;
  ageMax: number;
  primaryText: string;
  headline: string;
  imagePath?: string;
  status: 'PAUSED' | 'ACTIVE';
}

export interface WebsiteMenuItem {
  id: string;
  name: string;
  price: number;
  badge: string;
  description: string;
  image: string;
}

export interface WebsiteGalleryItem {
  id: string;
  image: string;
  caption: string;
}

export interface WebsiteVideoConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  url: string;
  poster: string;
}

export interface WebsiteConfig {
  brandName: string;
  tagline: string;
  phone: string;
  zaloUrl: string;
  facebookUrl: string;
  messengerUrl: string;
  tiktokUrl: string;
  area: string;
  openHours: string;
  shippingNote: string;
  promoBanner: string;
  items: WebsiteMenuItem[];
  gallery?: WebsiteGalleryItem[];
  video?: WebsiteVideoConfig;
}

export interface TargetGroup {
  id: string;
  name: string;
  url: string;
  area: string;
  notes: string;
  lastPostedAt: string | null;
  postCount: number;
  createdAt: string;
}

export interface CreateTargetGroupInput {
  name: string;
  url: string;
  area?: string;
  notes?: string;
}

export interface GenerateGroupVariantInput {
  groupId: string;
  topic: string;
  style?: string;
}

export interface GenerateGroupVariantResult {
  groupId: string;
  body: string;
  hashtags: string;
  modelUsed: string;
}

export interface DashboardOverview {
  kpis: {
    contentCreated: { value: number; delta: string };
    postsPublished: { value: number; delta: string };
    totalReach: { value: number; delta: string };
    totalEngagement: { value: number; delta: string };
    commentsMessages: { value: number; delta: string };
    estimatedOrders: { value: number; delta: string };
  };
  channels: ChannelSummary[];
  reachSeries: ReachPoint[];
  recentActivities: ActivityLog[];
  pendingApprovals: ContentPost[];
  schedulerEnabled: boolean;
  lastSyncedAt?: string | null;
  fbFollowers?: number | null;
}

export interface AppSettings {
  brandName: string;
  brandSubtitle: string;
  brandDescription: string;
  brandTone: string;
  brandPhone: string;
  targetAudience: string;
  geminiModel: GeminiModelId;
  hasGeminiApiKey: boolean;
  geminiKeyPreview: string;
  facebookMode: 'mock' | 'live';
  facebookPageId: string;
  facebookPageName: string;
  hasFacebookToken: boolean;
  facebookTokenPreview: string;
  facebookConnected: boolean;
  tiktokMode: 'mock' | 'live';
  tiktokUsername: string;
  hasTiktokToken: boolean;
  tiktokTokenPreview: string;
  tiktokConnected: boolean;
  tiktokDirectPost: boolean;
  schedulerEnabled: boolean;
  autoApproveAi: boolean;
}

export interface GenerateContentInput {
  agentId: string;
  topic: string;
  format: ContentFormat;
  tone?: string;
  extraNotes?: string;
  platform?: SocialPlatform;
}

export interface GenerateContentResult {
  title: string;
  body: string;
  hashtags: string;
  modelUsed: string;
  usedMockFallback: boolean;
  latencyMs: number;
}

export interface GenerateVideoInput {
  prompt: string;
  useRealBanhGioRefs?: boolean;
  aspectRatio?: '9:16' | '16:9';
}

export interface GenerateVideoResult {
  filePath: string;
  fileName: string;
  modelUsed: string;
  latencyMs: number;
  sizeMb: string;
}

export interface CreatePostInput {
  title: string;
  body: string;
  hashtags?: string;
  platform?: SocialPlatform;
  format?: ContentFormat;
  status?: PostStatus;
  agentId?: string;
  agentName?: string;
  imageUrl?: string | null;
  scheduledAt?: string | null;
}

export interface UpdatePostInput {
  id: string;
  title?: string;
  body?: string;
  hashtags?: string;
  status?: PostStatus;
  imageUrl?: string | null;
  scheduledAt?: string | null;
}

export interface SaveFacebookConfigInput {
  facebookMode: 'mock' | 'live';
  facebookPageId: string;
  facebookPageName: string;
  facebookAccessToken?: string;
}

export interface SaveTikTokConfigInput {
  tiktokMode: 'mock' | 'live';
  tiktokUsername: string;
  tiktokDirectPost: boolean;
  tiktokAccessToken?: string;
}

export interface SaveBrandSettingsInput {
  brandName: string;
  brandSubtitle: string;
  brandDescription: string;
  brandTone: string;
  brandPhone: string;
  targetAudience: string;
  geminiModel: GeminiModelId;
  schedulerEnabled: boolean;
  autoApproveAi: boolean;
}

export interface TestFacebookResult {
  ok: boolean;
  mode: 'mock' | 'live';
  pageName: string;
  message: string;
}

export interface PublishResult {
  ok: boolean;
  mode: 'mock' | 'live';
  externalPostId?: string;
  message: string;
  post?: ContentPost;
}

export interface DesktopApi {
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
  };
  dashboard: {
    getOverview: (rangeDays?: number) => Promise<DashboardOverview>;
    syncLive: () => Promise<SyncLiveResult>;
  };
  agents: {
    list: () => Promise<AiAgentDefinition[]>;
    run: (input: GenerateContentInput) => Promise<GenerateContentResult>;
    generateVideo: (input: GenerateVideoInput) => Promise<GenerateVideoResult>;
  };
  posts: {
    list: (filters?: { status?: PostStatus | 'all'; platform?: SocialPlatform | 'all'; search?: string }) => Promise<ContentPost[]>;
    create: (input: CreatePostInput) => Promise<ContentPost>;
    update: (input: UpdatePostInput) => Promise<ContentPost>;
    delete: (id: string) => Promise<{ ok: boolean }>;
    approve: (id: string) => Promise<ContentPost>;
    reject: (id: string) => Promise<ContentPost>;
    schedule: (id: string, scheduledAt: string) => Promise<ContentPost>;
    publishNow: (id: string) => Promise<PublishResult>;
  };
  facebook: {
    saveConfig: (input: SaveFacebookConfigInput) => Promise<AppSettings>;
    testConnection: () => Promise<TestFacebookResult>;
    publishVideo: (filePath: string, caption: string) => Promise<PublishResult>;
  };
  tiktok: {
    saveConfig: (input: SaveTikTokConfigInput) => Promise<AppSettings>;
    testConnection: () => Promise<TestFacebookResult>;
    publishVideo: (filePath: string, caption: string) => Promise<PublishResult>;
    oauthLogin: (
      clientKey: string,
      clientSecret: string
    ) => Promise<{ ok: boolean; accessToken?: string; refreshToken?: string; message: string }>;
  };
  settings: {
    get: () => Promise<AppSettings>;
    saveGeminiKey: (apiKey: string) => Promise<AppSettings>;
    clearGeminiKey: () => Promise<AppSettings>;
    saveBrand: (input: SaveBrandSettingsInput) => Promise<AppSettings>;
  };
  system: {
    listLogs: (limit?: number) => Promise<ActivityLog[]>;
    exportData: () => Promise<{ ok: boolean; filePath?: string; message: string }>;
    resetSeed: () => Promise<{ ok: boolean; message: string }>;
    revealFile: (filePath: string) => Promise<{ ok: boolean }>;
  };
  groups: {
    list: () => Promise<TargetGroup[]>;
    create: (input: CreateTargetGroupInput) => Promise<TargetGroup>;
    delete: (id: string) => Promise<{ ok: boolean }>;
    generateVariant: (input: GenerateGroupVariantInput) => Promise<GenerateGroupVariantResult>;
    openAndCopy: (groupId: string, content: string) => Promise<{ ok: boolean; group?: TargetGroup; message: string }>;
    openImagesFolder: () => Promise<{ ok: boolean; path?: string }>;
    listImages: () => Promise<Array<{ name: string; filePath: string; dataUrl: string }>>;
    copyImage: (filePath: string) => Promise<{ ok: boolean; message: string }>;
  };
  website: {
    getConfig: () => Promise<{ config: WebsiteConfig; liveUrl: string; assets: string[] }>;
    saveAndPublish: (config: WebsiteConfig) => Promise<{ ok: boolean; message: string; liveUrl: string }>;
    pickImage: () => Promise<{ ok: boolean; imagePath?: string; fileName?: string; message?: string }>;
    pickVideo: () => Promise<{ ok: boolean; videoPath?: string; fileName?: string; sizeMb?: string; message?: string }>;
    openLive: () => Promise<{ ok: boolean }>;
    copyUrl: () => Promise<{ ok: boolean; url: string }>;
  };
  ads: {
    getConfig: () => Promise<{ adAccountId: string; hasToken: boolean; tokenPreview: string }>;
    saveConfig: (input: SaveAdsConfigInput) => Promise<{ ok: boolean; adAccountId: string; hasToken: boolean; tokenPreview: string; message: string }>;
    getOverview: (datePreset?: AdsDatePreset) => Promise<AdsOverviewResult>;
    toggleCampaign: (campaignId: string, nextStatus: 'ACTIVE' | 'PAUSED') => Promise<{ ok: boolean; message: string }>;
    createCampaign: (input: CreateAdsCampaignInput) => Promise<{ ok: boolean; campaignId?: string; message: string }>;
    generateAdCopy: (topic?: string) => Promise<{ ok: boolean; primaryText: string; headline: string; message?: string }>;
    pickAdImage: () => Promise<{ ok: boolean; filePath?: string; fileName?: string }>;
    launchFullAd: (input: LaunchFullAdInput) => Promise<{ ok: boolean; campaignId?: string; adSetId?: string; adId?: string; message: string }>;
    openBilling: () => Promise<{ ok: boolean }>;
    openAdsManager: () => Promise<{ ok: boolean }>;
    analyzeWithAi: (datePreset?: AdsDatePreset) => Promise<{ ok: boolean; advice: string }>;
  };
}
