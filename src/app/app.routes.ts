import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'agenda',
  },
  {
    path: 'login',
    title: 'Iniciar Sesión | FisioCare',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'agenda',
    title: 'Agenda del Día | FisioCare',
    canActivate: [
      authGuard,
      roleGuard(['admin', 'recepcion', 'fisioterapeuta', 'pasante']),
    ],
    loadComponent: () =>
      import('./features/agenda/agenda.component').then((m) => m.AgendaComponent),
  },
  {
    path: 'pacientes',
    title: 'Pacientes e Historias Clínicas | FisioCare',
    canActivate: [
      authGuard,
      roleGuard(['admin', 'recepcion', 'fisioterapeuta', 'pasante']),
    ],
    loadComponent: () =>
      import('./features/patients/patients.component').then(
        (m) => m.PatientsComponent,
      ),
  },
  {
    path: 'evaluacion-inicial',
    redirectTo: 'pacientes',
  },
  {
    path: 'sesion',
    redirectTo: 'estacion',
  },
  {
    path: 'estacion',
    title: 'Estación En Sala | FisioCare',
    canActivate: [authGuard, roleGuard(['admin', 'fisioterapeuta', 'pasante'])],
    loadComponent: () =>
      import('./features/station/station.component').then(
        (m) => m.StationComponent,
      ),
  },
  {
    path: 'caja',
    title: 'Caja Multimoneda | FisioCare',
    canActivate: [authGuard, roleGuard(['admin', 'recepcion'])],
    loadComponent: () =>
      import('./features/cashier/cashier.component').then(
        (m) => m.CashierComponent,
      ),
  },
  {
    path: 'presupuestos',
    title: 'Presupuestos | FisioCare',
    canActivate: [
      authGuard,
      roleGuard(['admin', 'recepcion', 'fisioterapeuta']),
    ],
    loadComponent: () =>
      import('./features/budgets/budgets.component').then(
        (m) => m.BudgetsComponent,
      ),
  },
  {
    path: 'usuarios',
    title: 'Usuarios | FisioCare',
    canActivate: [authGuard, roleGuard(['admin'])],
    loadComponent: () =>
      import('./features/users/users.component').then(
        (m) => m.UsersComponent,
      ),
  },
  {
    path: 'configuracion',
    title: 'Configuración | FisioCare',
    canActivate: [authGuard, roleGuard(['admin', 'recepcion'])],
    loadComponent: () =>
      import('./features/settings/settings-page.component').then(
        (m) => m.SettingsPageComponent,
      ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'mensajes',
      },
      {
        path: 'mensajes',
        title: 'Mensajes y WhatsApp | Configuración | FisioCare',
        canActivate: [roleGuard(['admin', 'recepcion'])],
        loadComponent: () =>
          import('./features/settings/components/message-templates-settings/message-templates-settings.component').then(
            (m) => m.MessageTemplatesSettingsComponent,
          ),
      },
      {
        path: 'sesiones',
        title: 'Sesiones y Precios | Configuración | FisioCare',
        canActivate: [roleGuard(['admin', 'recepcion'])],
        loadComponent: () =>
          import('./features/settings/components/service-prices-settings/service-prices-settings.component').then(
            (m) => m.ServicePricesSettingsComponent,
          ),
      },
      {
        path: 'catalogos',
        title: 'Catálogos Clínicos | Configuración | FisioCare',
        canActivate: [roleGuard(['admin'])],
        loadComponent: () =>
          import('./features/clinical-catalogs/clinical-catalogs-page.component').then(
            (m) => m.ClinicalCatalogsPageComponent,
          ),
      },
    ],
  },
  {
    path: 'catalogos',
    redirectTo: 'configuracion/catalogos',
  },
  {
    path: 'ayuda',
    title: 'Centro de Ayuda | FisioCare',
    canActivate: [
      authGuard,
      roleGuard(['admin', 'recepcion', 'fisioterapeuta', 'pasante']),
    ],
    loadComponent: () =>
      import('./features/help/help.component').then((m) => m.HelpComponent),
  },
  {
    path: '**',
    redirectTo: 'agenda',
  },
];
