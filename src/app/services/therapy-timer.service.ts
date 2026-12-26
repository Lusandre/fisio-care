import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export interface TherapyTimer {
  id: string;
  patientId: string;
  patientName: string;
  stationLabel: string;
  optionId: string;
  therapyName: string;
  durationMinutes: number;
  endsAtMs: number;
  status: 'running' | 'completed';
  notified: boolean;
  dismissed: boolean;
}

const STORAGE_KEY = 'fisio_station_timers_v1';

@Injectable({
  providedIn: 'root',
})
export class TherapyTimerService {
  private readonly destroyRef = inject(DestroyRef);
  private audioCtx: AudioContext | null = null;
  private tickIntervalId: ReturnType<typeof setInterval> | null = null;

  private readonly timersSignal = signal<TherapyTimer[]>(this.loadFromStorage());
  private readonly nowMsSignal = signal<number>(Date.now());

  readonly timers = this.timersSignal.asReadonly();
  readonly nowMs = this.nowMsSignal.asReadonly();

  readonly completedAlerts = computed(() =>
    this.timersSignal().filter((t) => t.status === 'completed' && !t.dismissed),
  );

  constructor() {
    this.checkExpiredTimers(Date.now());
    this.syncTickLoop();

    this.destroyRef.onDestroy(() => {
      this.stopTickLoop();
      if (this.audioCtx) {
        void this.audioCtx.close().catch(() => undefined);
        this.audioCtx = null;
      }
    });
  }

  private syncTickLoop(): void {
    const hasRunning = this.timersSignal().some((t) => t.status === 'running');
    if (hasRunning && !this.tickIntervalId) {
      this.tickIntervalId = setInterval(() => {
        const now = Date.now();
        this.nowMsSignal.set(now);
        this.checkExpiredTimers(now);
      }, 1000);
    } else if (!hasRunning && this.tickIntervalId) {
      this.stopTickLoop();
    }
  }

  private stopTickLoop(): void {
    if (this.tickIntervalId) {
      clearInterval(this.tickIntervalId);
      this.tickIntervalId = null;
    }
  }

  getNotificationPermission(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  }

  async requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (Notification.permission === 'default') {
      try {
        return await Notification.requestPermission();
      } catch {
        return Notification.permission;
      }
    }
    return Notification.permission;
  }

  startTimer(params: {
    patientId: string;
    patientName: string;
    stationLabel: string;
    optionId: string;
    therapyName: string;
    durationMinutes: number;
  }): void {
    const minutes = Math.max(1, Math.min(180, Math.round(params.durationMinutes)));
    const id = `${params.patientId}:${params.optionId}`;
    const now = Date.now();
    const timer: TherapyTimer = {
      id,
      patientId: params.patientId,
      patientName: params.patientName,
      stationLabel: params.stationLabel,
      optionId: params.optionId,
      therapyName: params.therapyName,
      durationMinutes: minutes,
      endsAtMs: now + minutes * 60_000,
      status: 'running',
      notified: false,
      dismissed: false,
    };

    this.unlockAudioContext();
    this.nowMsSignal.set(now);
    this.timersSignal.update((prev) => [...prev.filter((t) => t.id !== id), timer]);
    this.saveToStorage();
    this.syncTickLoop();
  }

  restoreTimer(timer: TherapyTimer): void {
    const now = Date.now();
    const restored: TherapyTimer =
      timer.status === 'running' && now >= timer.endsAtMs
        ? { ...timer, status: 'completed', notified: true, dismissed: false }
        : { ...timer };
    this.nowMsSignal.set(now);
    this.timersSignal.update((prev) => [...prev.filter((t) => t.id !== restored.id), restored]);
    this.saveToStorage();
    this.syncTickLoop();
  }

  cancelTimer(patientId: string, optionId: string): void {
    const id = `${patientId}:${optionId}`;
    this.timersSignal.update((prev) => prev.filter((t) => t.id !== id));
    this.saveToStorage();
    this.syncTickLoop();
  }

  clearPatientTimers(patientId: string): void {
    this.timersSignal.update((prev) => prev.filter((t) => t.patientId !== patientId));
    this.saveToStorage();
    this.syncTickLoop();
  }

  dismissAlert(timerId: string): void {
    this.timersSignal.update((prev) =>
      prev.map((t) => (t.id === timerId ? { ...t, dismissed: true } : t)),
    );
    this.saveToStorage();
  }

  getTimerForTherapy(patientId: string, optionId: string): TherapyTimer | null {
    const id = `${patientId}:${optionId}`;
    return this.timersSignal().find((t) => t.id === id) ?? null;
  }

  getMostUrgentTimerForPatient(patientId: string | null): TherapyTimer | null {
    if (!patientId) return null;
    const patientTimers = this.timersSignal().filter(
      (t) => t.patientId === patientId && !(t.status === 'completed' && t.dismissed),
    );
    if (patientTimers.length === 0) return null;
    const completed = patientTimers.find((t) => t.status === 'completed');
    if (completed) return completed;
    return patientTimers.reduce((soonest, current) =>
      current.endsAtMs < soonest.endsAtMs ? current : soonest,
    );
  }

  hasRunningTimersForPatient(patientId: string | null): boolean {
    if (!patientId) return false;
    return this.timersSignal().some((t) => t.patientId === patientId && t.status === 'running');
  }

  formatRemaining(timer: TherapyTimer): string {
    if (timer.status === 'completed') return '00:00';
    const remainingSec = Math.max(0, Math.ceil((timer.endsAtMs - this.nowMsSignal()) / 1000));
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  private checkExpiredTimers(now: number): void {
    const current = this.timersSignal();
    const expired = current.filter((t) => t.status === 'running' && now >= t.endsAtMs);
    if (expired.length === 0) return;

    this.timersSignal.update((prev) =>
      prev.map((t) =>
        t.status === 'running' && now >= t.endsAtMs
          ? { ...t, status: 'completed', notified: true }
          : t,
      ),
    );
    this.saveToStorage();
    this.syncTickLoop();

    for (const timer of expired) {
      void this.triggerAlert(timer);
    }
  }

  private async triggerAlert(timer: TherapyTimer): Promise<void> {
    void this.playChime();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([200, 100, 200]);
      } catch {
        // Ignorar si el navegador bloquea vibración sin interacción reciente
      }
    }

    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const title = `Temporizador finalizado · ${timer.stationLabel}`;
    const body = `${timer.therapyName} (${timer.durationMinutes} min) para ${timer.patientName}.`;

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/icons/icon-192x192.png',
            badge: '/icons/icon-192x192.png',
            tag: `therapy-timer-${timer.id}`,
            requireInteraction: true,
          });
          return;
        }
      }
      new Notification(title, {
        body,
        icon: '/icons/icon-192x192.png',
        tag: `therapy-timer-${timer.id}`,
      });
    } catch {
      // Fallback silencioso: la alerta visual en pantalla sigue activa
    }
  }

  private unlockAudioContext(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => undefined);
      }
    } catch {
      // Ignorar si el navegador bloquea el contexto de audio
    }
  }

  private async playChime(): Promise<void> {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
      }
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const now = ctx.currentTime;
      const notes = [880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.3);
      });
    } catch {
      // Ignorar si el contexto de audio requiere gesto previo
    }
  }

  private loadFromStorage(): TherapyTimer[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as TherapyTimer[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.timersSignal()));
    } catch {
      // Ignorar errores de cuota
    }
  }
}
