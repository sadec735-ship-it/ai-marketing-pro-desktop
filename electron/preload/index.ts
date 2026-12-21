import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopApi } from '../../shared/types';

const desktopApi: DesktopApi = {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
  },
  dashboard: {
    getOverview: (rangeDays?: number) => ipcRenderer.invoke('dashboard:getOverview', rangeDays),
    syncLive: () => ipcRenderer.invoke('dashboard:syncLive'),
  },
  agents: {
    list: () => ipcRenderer.invoke('agents:list'),
    run: (input) => ipcRenderer.invoke('agents:run', input),
    generateVideo: (input) => ipcRenderer.invoke('agents:generateVideo', input),
  },
  posts: {
    list: (filters) => ipcRenderer.invoke('posts:list', filters),
    create: (input) => ipcRenderer.invoke('posts:create', input),
    update: (input) => ipcRenderer.invoke('posts:update', input),
    delete: (id) => ipcRenderer.invoke('posts:delete', id),
    approve: (id) => ipcRenderer.invoke('posts:approve', id),
    reject: (id) => ipcRenderer.invoke('posts:reject', id),
    schedule: (id, scheduledAt) => ipcRenderer.invoke('posts:schedule', id, scheduledAt),
    publishNow: (id) => ipcRenderer.invoke('posts:publishNow', id),
  },
  facebook: {
    saveConfig: (input) => ipcRenderer.invoke('facebook:saveConfig', input),
    testConnection: () => ipcRenderer.invoke('facebook:testConnection'),
    publishVideo: (filePath, caption) => ipcRenderer.invoke('facebook:publishVideo', filePath, caption),
  },
  tiktok: {
    saveConfig: (input) => ipcRenderer.invoke('tiktok:saveConfig', input),
    testConnection: () => ipcRenderer.invoke('tiktok:testConnection'),
    publishVideo: (filePath, caption) => ipcRenderer.invoke('tiktok:publishVideo', filePath, caption),
    oauthLogin: (clientKey, clientSecret) => ipcRenderer.invoke('tiktok:oauthLogin', clientKey, clientSecret),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    saveGeminiKey: (apiKey) => ipcRenderer.invoke('settings:saveGeminiKey', apiKey),
    clearGeminiKey: () => ipcRenderer.invoke('settings:clearGeminiKey'),
    saveBrand: (input) => ipcRenderer.invoke('settings:saveBrand', input),
  },
  system: {
    listLogs: (limit) => ipcRenderer.invoke('system:listLogs', limit),
    exportData: () => ipcRenderer.invoke('system:exportData'),
    resetSeed: () => ipcRenderer.invoke('system:resetSeed'),
    revealFile: (filePath) => ipcRenderer.invoke('system:revealFile', filePath),
  },
  groups: {
    list: () => ipcRenderer.invoke('groups:list'),
    create: (input) => ipcRenderer.invoke('groups:create', input),
    delete: (id) => ipcRenderer.invoke('groups:delete', id),
    generateVariant: (input) => ipcRenderer.invoke('groups:generateVariant', input),
    openAndCopy: (groupId, content) => ipcRenderer.invoke('groups:openAndCopy', groupId, content),
    openImagesFolder: () => ipcRenderer.invoke('groups:openImagesFolder'),
    listImages: () => ipcRenderer.invoke('groups:listImages'),
    copyImage: (filePath) => ipcRenderer.invoke('groups:copyImage', filePath),
  },
  website: {
    getConfig: () => ipcRenderer.invoke('website:getConfig'),
    saveAndPublish: (config) => ipcRenderer.invoke('website:saveAndPublish', config),
    pickImage: () => ipcRenderer.invoke('website:pickImage'),
    pickVideo: () => ipcRenderer.invoke('website:pickVideo'),
    openLive: () => ipcRenderer.invoke('website:openLive'),
    copyUrl: () => ipcRenderer.invoke('website:copyUrl'),
  },
  ads: {
    getConfig: () => ipcRenderer.invoke('ads:getConfig'),
    saveConfig: (input) => ipcRenderer.invoke('ads:saveConfig', input),
    getOverview: (datePreset) => ipcRenderer.invoke('ads:getOverview', datePreset),
    toggleCampaign: (campaignId, nextStatus) => ipcRenderer.invoke('ads:toggleCampaign', campaignId, nextStatus),
    createCampaign: (input) => ipcRenderer.invoke('ads:createCampaign', input),
    generateAdCopy: (topic) => ipcRenderer.invoke('ads:generateAdCopy', topic),
    pickAdImage: () => ipcRenderer.invoke('ads:pickAdImage'),
    launchFullAd: (input) => ipcRenderer.invoke('ads:launchFullAd', input),
    openBilling: () => ipcRenderer.invoke('ads:openBilling'),
    openAdsManager: () => ipcRenderer.invoke('ads:openAdsManager'),
    analyzeWithAi: (datePreset) => ipcRenderer.invoke('ads:analyzeWithAi', datePreset),
  },
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);
