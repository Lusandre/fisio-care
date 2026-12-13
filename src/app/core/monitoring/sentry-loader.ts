import { environment } from '../../../environments/environment';

type SentryModule = typeof import('@sentry/angular');

let sentryInstance: SentryModule | null = null;
let loadPromise: Promise<SentryModule | null> | null = null;
const pendingErrors: unknown[] = [];

export function initSentryDeferred(): Promise<SentryModule | null> {
  if (!environment.sentryDsn) {
    return Promise.resolve(null);
  }
  if (sentryInstance) {
    return Promise.resolve(sentryInstance);
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = import('@sentry/angular')
    .then((Sentry) => {
      Sentry.init({
        dsn: environment.sentryDsn,
        environment: environment.sentryEnvironment,
        release: environment.appRelease,
        dataCollection: {
          userInfo: false,
        },
        integrations: [Sentry.browserTracingIntegration()],
        tracesSampleRate: environment.sentryTracesSampleRate,
        tracePropagationTargets: [
          'localhost',
          /^https:\/\/zdpkqadcvidebpkheduk\.supabase\.co/,
        ],
        beforeSend(event) {
          if (event.request) {
            delete event.request.data;
            delete event.request.cookies;
          }
          return event;
        },
      });

      sentryInstance = Sentry;

      while (pendingErrors.length > 0) {
        const queued = pendingErrors.shift();
        Sentry.captureException(queued);
      }

      return Sentry;
    })
    .catch(() => null);

  return loadPromise;
}

export function captureSentryException(error: unknown): void {
  if (!environment.sentryDsn) return;

  if (sentryInstance) {
    sentryInstance.captureException(error);
    return;
  }

  if (pendingErrors.length < 20) {
    pendingErrors.push(error);
  }
  void initSentryDeferred();
}
