import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { BUDGET_REPOSITORY } from './core/repositories/budget.repository';
import { CLINIC_REPOSITORY } from './core/repositories/clinic.repository';
import { MESSAGE_TEMPLATE_REPOSITORY } from './core/repositories/message-template.repository';
import { STATION_REPOSITORY } from './core/repositories/station.repository';
import { USERS_REPOSITORY } from './core/repositories/users.repository';
import { SupabaseBudgetRepository } from './core/repositories/supabase/supabase-budget.repository';
import { SupabaseClinicRepository } from './core/repositories/supabase/supabase-clinic.repository';
import { SupabaseMessageTemplateRepository } from './core/repositories/supabase/supabase-message-template.repository';
import { SupabaseStationRepository } from './core/repositories/supabase/supabase-station.repository';
import { SupabaseUsersRepository } from './core/repositories/supabase/supabase-users.repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: CLINIC_REPOSITORY, useExisting: SupabaseClinicRepository },
    { provide: STATION_REPOSITORY, useExisting: SupabaseStationRepository },
    { provide: USERS_REPOSITORY, useExisting: SupabaseUsersRepository },
    { provide: BUDGET_REPOSITORY, useExisting: SupabaseBudgetRepository },
    { provide: MESSAGE_TEMPLATE_REPOSITORY, useExisting: SupabaseMessageTemplateRepository },
  ]
};
