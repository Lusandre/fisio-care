import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  NetworkStatusService,
  isNetworkOfflineError,
  toFriendlyNetworkError,
} from './network-status.service';

describe('NetworkStatusService & helpers', () => {
  it('updates isOnline signal on window online/offline events', () => {
    TestBed.configureTestingModule({ providers: [NetworkStatusService] });
    const service = TestBed.inject(NetworkStatusService);

    window.dispatchEvent(new Event('offline'));
    expect(service.isOnline()).toBe(false);

    window.dispatchEvent(new Event('online'));
    expect(service.isOnline()).toBe(true);
  });

  it('detects common network error messages', () => {
    expect(isNetworkOfflineError(new Error('Failed to fetch'))).toBe(true);
    expect(isNetworkOfflineError(new Error('NetworkError when attempting to fetch'))).toBe(true);
    expect(isNetworkOfflineError('ERR_INTERNET_DISCONNECTED')).toBe(true);
    expect(isNetworkOfflineError('NETWORK_ERROR')).toBe(true);
    expect(isNetworkOfflineError(new Error('Validation failed'))).toBe(false);
  });

  it('formats friendly network messages and falls back cleanly', () => {
    expect(toFriendlyNetworkError(new Error('Failed to fetch'), 'Fallback')).toContain(
      'Sin conexión a internet',
    );
    expect(toFriendlyNetworkError(new Error('Custom DB error'), 'Fallback')).toBe(
      'Custom DB error',
    );
    expect(toFriendlyNetworkError(new Error('   '), 'Fallback')).toBe('Fallback');
    expect(toFriendlyNetworkError({ unknown: true }, 'Fallback')).toBe('Fallback');
  });
});
