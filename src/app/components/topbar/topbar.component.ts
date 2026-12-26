import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideLogOut, lucideMenu } from '@ng-icons/lucide';
import { AuthService } from '../../core/auth/auth.service';
import { TherapyTimerService } from '../../services/therapy-timer.service';

@Component({
  selector: 'app-topbar',
  imports: [RouterLink, NgIcon],
  providers: [provideIcons({ lucideMenu, lucideLogOut, lucideChevronDown })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  templateUrl: './topbar.component.html',
})
export class TopbarComponent {
  protected readonly auth = inject(AuthService);
  private readonly timerService = inject(TherapyTimerService);

  private readonly mobileMenuBtn = viewChild<ElementRef<HTMLButtonElement>>('mobileMenuBtn');
  private readonly userMenuBtn = viewChild<ElementRef<HTMLButtonElement>>('userMenuBtn');
  private readonly logoutBtn = viewChild<ElementRef<HTMLButtonElement>>('logoutBtn');

  readonly mobileMenuOpen = input<boolean>(false);
  readonly openMobileMenu = output<void>();

  protected readonly userMenuOpen = signal(false);
  protected readonly confirmingSignOut = signal(false);

  private wasMobileMenuOpen = false;

  protected readonly hasRunningTimers = computed(() =>
    this.timerService.timers().some((t) => t.status === 'running'),
  );

  constructor() {
    effect(() => {
      const open = this.mobileMenuOpen();
      if (this.wasMobileMenuOpen && !open) {
        queueMicrotask(() => {
          this.mobileMenuBtn()?.nativeElement.focus();
        });
      }
      this.wasMobileMenuOpen = open;
    });
  }

  protected toggleUserMenu(): void {
    const next = !this.userMenuOpen();
    this.userMenuOpen.set(next);
    this.confirmingSignOut.set(false);
    if (next) {
      queueMicrotask(() => {
        this.logoutBtn()?.nativeElement.focus();
      });
    }
  }

  protected closeUserMenu(restoreFocus = false): void {
    if (!this.userMenuOpen()) return;
    this.userMenuOpen.set(false);
    this.confirmingSignOut.set(false);
    if (restoreFocus) {
      queueMicrotask(() => {
        this.userMenuBtn()?.nativeElement.focus();
      });
    }
  }

  protected onEscape(): void {
    if (this.userMenuOpen()) {
      this.closeUserMenu(true);
    }
  }

  protected requestSignOut(): void {
    if (this.auth.signingOut()) return;
    if (this.hasRunningTimers() && !this.confirmingSignOut()) {
      this.confirmingSignOut.set(true);
      return;
    }
    this.closeUserMenu(false);
    void this.auth.signOut();
  }

  protected cancelSignOut(): void {
    this.confirmingSignOut.set(false);
  }
}
