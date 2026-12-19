import { Notification } from 'electron';
import { LocalDatabase } from './database';
import { FacebookService } from './facebookService';

export class AutoPostScheduler {
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;

  constructor(
    private db: LocalDatabase,
    private fb: FacebookService
  ) {}

  public start(intervalMs = 30_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    void this.tick();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      const settings = this.db.getSettings();
      if (!settings.schedulerEnabled) return;

      const duePosts = this.db.getDueScheduledPosts();
      for (const post of duePosts) {
        if (post.platform !== 'facebook') continue;
        const result = await this.fb.publishPost(post.id);
        if (Notification.isSupported()) {
          new Notification({
            title: result.ok ? 'AI Marketing Pro — Đã tự động đăng bài' : 'AI Marketing Pro — Lỗi đăng bài tự động',
            body: result.ok ? `"${post.title}" đã đăng lên Facebook (${result.mode.toUpperCase()}).` : result.message,
          }).show();
        }
      }
    } finally {
      this.isTicking = false;
    }
  }
}
