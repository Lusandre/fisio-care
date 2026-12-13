import { TestBed } from '@angular/core/testing';
import { ErrorNotificationService } from './error-notification.service';
import { GlobalErrorHandler } from './global-error.handler';

describe('GlobalErrorHandler', () => {
  let handler: GlobalErrorHandler;
  let notifications: ErrorNotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [GlobalErrorHandler, ErrorNotificationService],
    });

    handler = TestBed.inject(GlobalErrorHandler);
    notifications = TestBed.inject(ErrorNotificationService);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    notifications.dismiss();
    vi.restoreAllMocks();
  });

  it('detects dynamic chunk load errors and prompts reload', () => {
    handler.handleError(new Error('Failed to fetch dynamically imported module: /chunk-ABC.js'));

    const notice = notifications.activeNotice();
    expect(notice).not.toBeNull();
    expect(notice?.isChunkError).toBe(true);
    expect(notice?.title).toContain('Nueva versión');
  });

  it('ignores benign ResizeObserver browser noise', () => {
    handler.handleError(new Error('ResizeObserver loop completed with undelivered notifications.'));
    expect(notifications.activeNotice()).toBeNull();
  });

  it('notifies a friendly message on unexpected runtime errors', () => {
    handler.handleError(new Error('Unexpected database timeout'));

    const notice = notifications.activeNotice();
    expect(notice).not.toBeNull();
    expect(notice?.isChunkError).toBe(false);
    expect(notice?.title).toContain('error inesperado');
  });
});
