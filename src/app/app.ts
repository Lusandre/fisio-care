import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { TopbarComponent } from './components/topbar/topbar.component';
import { AuthService } from './core/auth/auth.service';
import { ErrorNotificationService } from './core/errors/error-notification.service';
import { NetworkStatusService } from './core/network/network-status.service';
import { PwaUpdateService } from './core/pwa/pwa-update.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SidebarComponent, TopbarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly errorNotifications = inject(ErrorNotificationService);
  protected readonly network = inject(NetworkStatusService);
  protected readonly pwaUpdate = inject(PwaUpdateService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  protected readonly mobileMenuOpen = signal(false);
  protected readonly isInitialLoginRoute =
    this.document.location?.pathname.startsWith('/login') ?? false;

  private readonly settledUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: null },
  );

  protected readonly isShellReady = computed(
    () => !this.auth.loading() && this.settledUrl() !== null,
  );

  protected readonly showLoginLoadingSkeleton = computed(
    () => !this.isShellReady() && this.isInitialLoginRoute,
  );

  protected readonly showAppShell = computed(() => {
    const url = this.settledUrl();
    if (!this.isShellReady() || !url) {
      return !this.isInitialLoginRoute;
    }
    return !url.startsWith('/login');
  });
}
