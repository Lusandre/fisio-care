import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import {
  captureSentryException,
  initSentryDeferred,
} from './app/core/monitoring/sentry-loader';

function scheduleDeferredSentry(): void {
  const start = () => {
    void initSentryDeferred();
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    (
      window as Window & {
        requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
      }
    ).requestIdleCallback(start, { timeout: 4000 });
  } else {
    setTimeout(start, 2500);
  }
}

bootstrapApplication(App, appConfig)
  .then(() => {
    scheduleDeferredSentry();
  })
  .catch((err) => {
    captureSentryException(err);
    console.error(err);
  });
