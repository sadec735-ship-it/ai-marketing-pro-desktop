import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { SecretStore } from '../services/secretStore';
import { LocalDatabase } from '../services/database';
import { GeminiService } from '../services/geminiService';
import { FacebookService } from '../services/facebookService';
import { TikTokService } from '../services/tiktokService';
import { AdsService } from '../services/adsService';
import { AutoPostScheduler } from '../services/scheduler';
import { registerIpcHandlers } from './ipc';

let mainWindow: BrowserWindow | null = null;
let scheduler: AutoPostScheduler | null = null;
let database: LocalDatabase | null = null;

async function createMainWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    frame: false,
    backgroundColor: '#0d0e11',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL || (!app.isPackaged && process.env.NODE_ENV === 'development' ? 'http://localhost:5173' : null);

  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const indexPath = path.join(__dirname, '..', '..', '..', 'dist', 'index.html');
    await mainWindow.loadFile(indexPath);
  }
}

app.whenReady().then(async () => {
  const secretStore = new SecretStore();
  database = new LocalDatabase(secretStore);
  await database.init();

  const gemini = new GeminiService(database, secretStore);
  const facebook = new FacebookService(database, secretStore);
  const tiktok = new TikTokService(database, secretStore);
  const ads = new AdsService(database, secretStore, gemini);
  scheduler = new AutoPostScheduler(database, facebook);

  registerIpcHandlers({
    getMainWindow: () => mainWindow,
    db: database,
    secretStore,
    gemini,
    facebook,
    tiktok,
    ads,
  });

  await createMainWindow();
  scheduler.start(30_000);

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  scheduler?.stop();
  database?.persist();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
