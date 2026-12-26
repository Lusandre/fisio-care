import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorNotificationService } from './error-notification.service';

describe('ErrorNotificationService', () => {
  let service: ErrorNotificationService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [ErrorNotificationService] });
    service = TestBed.inject(ErrorNotificationService);
  });

  afterEach(() => {
    service.dismiss();
    vi.useRealTimers();
  });

  it('shows a notice with incrementing id and auto-dismisses non-chunk errors after 8s', () => {
    service.notify({ title: 'Error', message: 'Algo falló', isChunkError: false });
    expect(service.activeNotice()).toEqual({
      id: 1,
      title: 'Error',
      message: 'Algo falló',
      isChunkError: false,
    });

    vi.advanceTimersByTime(7999);
    expect(service.activeNotice()).not.toBeNull();

    vi.advanceTimersByTime(1);
    expect(service.activeNotice()).toBeNull();
  });

  it('does not auto-dismiss chunk errors until manually dismissed', () => {
    service.notify({ title: 'Nueva versión', message: 'Recarga', isChunkError: true });
    vi.advanceTimersByTime(20000);
    expect(service.activeNotice()?.isChunkError).toBe(true);

    service.dismiss();
    expect(service.activeNotice()).toBeNull();
  });

  it('replaces previous notice timer when notified again', () => {
    service.notify({ title: 'First', message: '1', isChunkError: false });
    vi.advanceTimersByTime(5000);
    service.notify({ title: 'Second', message: '2', isChunkError: false });

    vi.advanceTimersByTime(5000);
    expect(service.activeNotice()?.title).toBe('Second');
    expect(service.activeNotice()?.id).toBe(2);

    vi.advanceTimersByTime(3000);
    expect(service.activeNotice()).toBeNull();
  });
});
