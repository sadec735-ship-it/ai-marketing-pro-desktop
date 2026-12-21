import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export type SecretKeyName =
  | 'gemini_api_key'
  | 'facebook_access_token'
  | 'meta_ads_token'
  | 'tiktok_access_token'
  | 'tiktok_refresh_token'
  | 'tiktok_client_key'
  | 'tiktok_client_secret';

interface EncryptedSecretFile {
  encrypted: boolean;
  values: Partial<Record<SecretKeyName, string>>;
}

export class SecretStore {
  private filePath: string;

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'secrets.enc.json');
  }

  private readStore(): EncryptedSecretFile {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { encrypted: true, values: {} };
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as EncryptedSecretFile;
      return {
        encrypted: Boolean(parsed.encrypted),
        values: parsed.values ?? {},
      };
    } catch {
      return { encrypted: true, values: {} };
    }
  }

  private writeStore(store: EncryptedSecretFile): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  public setSecret(key: SecretKeyName, plainValue: string): void {
    const trimmed = plainValue.trim();
    const store = this.readStore();
    if (!trimmed) {
      delete store.values[key];
      this.writeStore(store);
      return;
    }

    if (safeStorage.isEncryptionAvailable()) {
      const encryptedBuffer = safeStorage.encryptString(trimmed);
      store.encrypted = true;
      store.values[key] = encryptedBuffer.toString('base64');
    } else {
      store.encrypted = false;
      store.values[key] = Buffer.from(trimmed, 'utf-8').toString('base64');
    }
    this.writeStore(store);
  }

  public getSecret(key: SecretKeyName): string | null {
    const store = this.readStore();
    const stored = store.values[key];
    if (!stored) return null;
    try {
      const buf = Buffer.from(stored, 'base64');
      if (store.encrypted && safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(buf);
      }
      return buf.toString('utf-8');
    } catch {
      return null;
    }
  }

  public clearSecret(key: SecretKeyName): void {
    const store = this.readStore();
    delete store.values[key];
    this.writeStore(store);
  }

  public getMaskedPreview(key: SecretKeyName): string {
    const value = this.getSecret(key);
    if (!value) return '';
    if (value.length <= 8) return '••••••••';
    return `${value.slice(0, 4)}••••••••${value.slice(-4)}`;
  }
}
