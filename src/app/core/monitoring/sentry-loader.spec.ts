import { describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { captureSentryException, initSentryDeferred } from './sentry-loader';

describe('sentry-loader', () => {
  it('returns null when sentryDsn is empty and safely ignores captureSentryException', async () => {
    const originalDsn = environment.sentryDsn;
    try {
      (environment as { sentryDsn: string }).sentryDsn = '';
      const result = await initSentryDeferred();
      expect(result).toBeNull();
      expect(() => captureSentryException(new Error('test error'))).not.toThrow();
    } finally {
      (environment as { sentryDsn: string }).sentryDsn = originalDsn;
    }
  });
});
