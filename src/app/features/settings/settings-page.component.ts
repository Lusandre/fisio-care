import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideDollarSign, lucideListChecks, lucideMessageSquareText, lucideSettings } from '@ng-icons/lucide';
import { AuthService, StaffRole } from '../../core/auth/auth.service';

interface SettingsTabItem {
  label: string;
  description: string;
  route: string;
  icon: 'lucideMessageSquareText' | 'lucideListChecks' | 'lucideDollarSign';
  allowedRoles: readonly StaffRole[];
}

const SETTINGS_TABS: readonly SettingsTabItem[] = [
  {
    label: 'Mensajes y WhatsApp',
    description: 'Confirmaciones y respuestas rápidas',
    route: '/configuracion/mensajes',
    icon: 'lucideMessageSquareText',
    allowedRoles: ['admin', 'recepcion'],
  },
  {
    label: 'Sesiones y Precios',
    description: 'Tarifas en USD y servicios',
    route: '/configuracion/sesiones',
    icon: 'lucideDollarSign',
    allowedRoles: ['admin', 'recepcion'],
  },
  {
    label: 'Catálogos Clínicos',
    description: 'Listas y chips rápidos',
    route: '/configuracion/catalogos',
    icon: 'lucideListChecks',
    allowedRoles: ['admin'],
  },
];

@Component({
  selector: 'app-settings-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgIcon],
  providers: [
    provideIcons({
      lucideSettings,
      lucideMessageSquareText,
      lucideDollarSign,
      lucideListChecks,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings-page.component.html',
})
export class SettingsPageComponent {
  private readonly auth = inject(AuthService);

  protected readonly visibleTabs = computed(() => {
    const role = this.auth.role();
    if (!role) return [];
    return SETTINGS_TABS.filter((tab) => tab.allowedRoles.includes(role));
  });

  protected readonly subtitle = computed(() => {
    const hasCatalogs = this.visibleTabs().some((t) => t.route === '/configuracion/catalogos');
    return hasCatalogs
      ? 'Administra los mensajes preconfigurados, tarifas de sesiones y catálogos clínicos.'
      : 'Administra los mensajes preconfigurados y tarifas de sesiones de la clínica.';
  });
}
