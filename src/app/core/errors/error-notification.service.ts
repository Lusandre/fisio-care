import { Injectable, signal } from '@angular/core';

export interface AppErrorNotice {
  id: number;
  title: string;
  message: string;
  isChunkError: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ErrorNotificationService {
  private readonly noticeSignal = signal<AppErrorNotice | null>(null);
  private dismissTimerId: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;

  readonly activeNotice = this.noticeSignal.asReadonly();

  notify(notice: Omit<AppErrorNotice, 'id'>): void {
    this.clearTimer();

    this.noticeSignal.set({
      ...notice,
      id: this.nextId++,
    });

    if (!notice.isChunkError) {
      this.dismissTimerId = setTimeout(() => {
        this.noticeSignal.set(null);
      }, 8000);
    }
  }

  dismiss(): void {
    this.clearTimer();
    this.noticeSignal.set(null);
  }

  reloadApp(): void {
    window.location.reload();
  }

  private clearTimer(): void {
    if (this.dismissTimerId) {
      clearTimeout(this.dismissTimerId);
      this.dismissTimerId = null;
    }
  }
}
