import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { CLINIC_REPOSITORY } from './core/repositories/clinic.repository';
import { SupabaseClinicRepository } from './core/repositories/supabase/supabase-clinic.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: CLINIC_REPOSITORY, useExisting: SupabaseClinicRepository },
  ]
};
