import { ErrorHandler, Injectable, inject, isDevMode } from '@angular/core';
import { captureSentryException } from '../monitoring/sentry-loader';
import { ErrorNotificationService } from './error-notification.service';

const CHUNK_LOAD_PATTERNS = [
  'ChunkLoadError',
  'Loading chunk',
  'Failed to fetch dynamically imported module',
  'Importing a module script failed',
  'error loading dynamically imported module',
];

const IGNORED_BROWSER_NOISE = [
  'ResizeObserver loop completed with undelivered notifications',
  'ResizeObserver loop limit exceeded',
];

@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly notifications = inject(ErrorNotificationService);

  handleError(error: unknown): void {
    const rawMessage = this.extractMessage(error);

    if (IGNORED_BROWSER_NOISE.some((noise) => rawMessage.includes(noise))) {
      return;
    }

    if (isDevMode()) {
      console.error('[Somos Fisio · GlobalErrorHandler]', error);
    }

    captureSentryException(error);

    if (this.isChunkLoadError(rawMessage)) {
      this.notifications.notify({
        title: 'Nueva versión disponible',
        message: 'Se actualizó la aplicación. Recarga la página para continuar sin interrupciones.',
        isChunkError: true,
      });
      return;
    }

    this.notifications.notify({
      title: 'Ocurrió un error inesperado',
      message: 'Intenta nuevamente. Si el problema persiste, recarga la aplicación.',
      isChunkError: false,
    });
  }

  private extractMessage(error: unknown): string {
    if (!error) return '';
    if (typeof error === 'string') return error;
    if (error instanceof Error) {
      const rejection = (error as { rejection?: unknown }).rejection;
      if (rejection) {
        return `${error.message} ${this.extractMessage(rejection)}`;
      }
      return error.message;
    }
    if (typeof error === 'object' && 'message' in error) {
      return String((error as { message: unknown }).message);
    }
    return String(error);
  }

  private isChunkLoadError(message: string): boolean {
    return CHUNK_LOAD_PATTERNS.some((pattern) => message.includes(pattern));
  }
}
