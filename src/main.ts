import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import {
  captureSentryException,
  initSentryDeferred,
} from './app/core/monitoring/sentry-loader';

bootstrapApplication(App, appConfig)
  .then(() => {
    void initSentryDeferred();
  })
  .catch((err) => {
    captureSentryException(err);
    console.error(err);
  });
