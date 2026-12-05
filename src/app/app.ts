import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { AuthService } from './core/auth/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SidebarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      @if (auth.isAuthenticated()) {
        <app-sidebar
          class="print:hidden"
          [mobileOpen]="mobileMenuOpen()"
          (closeMobile)="mobileMenuOpen.set(false)"
        />
      }

      <div class="flex min-w-0 flex-1 flex-col">
        @if (auth.isAuthenticated()) {
          <!-- Mobile Top Bar -->
          <header class="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden print:hidden">
            <button
              type="button"
              (click)="mobileMenuOpen.set(true)"
              class="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              aria-label="Abrir menú lateral"
            >
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
              Menú
            </button>
            <span class="text-sm font-bold text-[#0F766E]">FisioCare</span>
            <span class="w-16"></span>
          </header>
        }

        <main [class]="auth.isAuthenticated() ? 'flex-1 p-4 sm:p-6 lg:p-8' : 'flex-1'">
          <div [class]="auth.isAuthenticated() ? 'mx-auto max-w-7xl' : ''">
            <router-outlet />
          </div>
        </main>
      </div>
    </div>
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly mobileMenuOpen = signal(false);
}
