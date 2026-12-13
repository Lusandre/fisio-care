import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('internet_disconnected') ||
    lower.includes('network_error')
  );
}

export function toFriendlyNetworkError(err: unknown, fallback: string): string {
  if (isNetworkOfflineError(err)) {
    return 'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.';
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

@Injectable({
  providedIn: 'root',
})
export class NetworkStatusService {
  private readonly destroyRef = inject(DestroyRef);

  readonly isOnline = signal<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  constructor() {
    if (typeof window === 'undefined') return;

    const handleOnline = () => this.isOnline.set(true);
    const handleOffline = () => this.isOnline.set(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    });
  }
}
