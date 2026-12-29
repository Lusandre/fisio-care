import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '../core/auth/auth.service';
import { toFriendlyNetworkError } from '../core/network/network-status.service';
import { SERVICE_PRICE_REPOSITORY } from '../core/repositories/service-price.repository';
import {
  CreateServicePriceDto,
  DEFAULT_SERVICE_PRICES,
  ServicePrice,
  UpdateServicePriceDto,
} from '../models/service-price.models';

const LOCAL_CACHE_KEY = 'fisio_service_prices_fallback_v1';

@Injectable({
  providedIn: 'root',
})
export class ServicePriceService {
  private readonly repository = inject(SERVICE_PRICE_REPOSITORY);
  private readonly auth = inject(AuthService);

  private readonly servicesSignal = signal<ServicePrice[]>(this.loadLocalFallback());
  private readonly loadingSignal = signal(false);
  private readonly savingIdsSignal = signal<ReadonlySet<string>>(new Set());
  private readonly errorMessageSignal = signal<string | null>(null);
  private readonly usingLocalFallbackSignal = signal(false);

  readonly services = this.servicesSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly savingId = computed<string | null>(() => {
    const first = this.savingIdsSignal().values().next();
    return first.done ? null : first.value;
  });
  readonly errorMessage = this.errorMessageSignal.asReadonly();
  readonly usingLocalFallback = this.usingLocalFallbackSignal.asReadonly();

  isSaving(id: string): boolean {
    return this.savingIdsSignal().has(id);
  }

  readonly activeServices = computed(() =>
    this.servicesSignal().filter((svc) => svc.isActive),
  );

  readonly sessionServices = computed(() =>
    this.servicesSignal().filter((svc) => svc.category === 'sesion'),
  );

  readonly extraServices = computed(() =>
    this.servicesSignal().filter((svc) => svc.category === 'adicional'),
  );

  readonly activeExtraServices = computed(() =>
    this.servicesSignal().filter((svc) => svc.category === 'adicional' && svc.isActive),
  );

  readonly defaultSessionPriceUsd = computed(() => {
    const primary =
      this.servicesSignal().find((svc) => svc.serviceKey === 'sesiones-fisioterapia') ??
      this.servicesSignal().find((svc) => svc.category === 'sesion' && svc.isActive);
    return primary ? primary.priceUsd : 30;
  });

  constructor() {
    effect(() => {
      if (this.auth.isAuthenticated()) {
        void this.reload();
      }
    });
  }

  async reload(): Promise<void> {
    this.loadingSignal.set(true);
    this.errorMessageSignal.set(null);

    try {
      const loaded = await this.repository.loadServicePrices();
      if (loaded.length > 0) {
        this.servicesSignal.set(loaded);
        this.saveLocalFallback(loaded);
        this.usingLocalFallbackSignal.set(false);
      } else {
        this.servicesSignal.set(this.cloneDefaults());
        this.usingLocalFallbackSignal.set(false);
      }
    } catch {
      this.usingLocalFallbackSignal.set(true);
      this.servicesSignal.set(this.loadLocalFallback());
    } finally {
      this.loadingSignal.set(false);
    }
  }

  getPriceByKey(key: string, fallbackUsd = 0): number {
    const found = this.servicesSignal().find((svc) => svc.serviceKey === key);
    return found ? found.priceUsd : fallbackUsd;
  }

  async saveServicePrice(id: string, dto: UpdateServicePriceDto): Promise<boolean> {
    this.addSavingId(id);
    this.errorMessageSignal.set(null);

    try {
      if (this.usingLocalFallbackSignal()) {
        const updated = this.servicesSignal().map((svc) =>
          svc.id === id
            ? {
                ...svc,
                name: dto.name.trim(),
                category: dto.category,
                description: dto.description.trim(),
                priceUsd: this.normalizePrice(dto.priceUsd),
                isSeparateFromConventional: dto.isSeparateFromConventional,
                isActive: dto.isActive,
                updatedAt: new Date().toISOString(),
              }
            : svc,
        );
        this.servicesSignal.set(updated);
        this.saveLocalFallback(updated);
        return true;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorMessageSignal.set(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
        return false;
      }

      const saved = await this.repository.updateServicePrice(id, {
        ...dto,
        priceUsd: this.normalizePrice(dto.priceUsd),
      });
      const next = this.servicesSignal().map((svc) => (svc.id === id ? saved : svc));
      this.servicesSignal.set(next);
      this.saveLocalFallback(next);
      return true;
    } catch (error) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(error, 'No se pudo actualizar el precio del servicio.'),
      );
      return false;
    } finally {
      this.removeSavingId(id);
    }
  }

  async createServicePrice(dto: CreateServicePriceDto): Promise<ServicePrice | null> {
    this.addSavingId('__creating__');
    this.errorMessageSignal.set(null);

    try {
      if (this.usingLocalFallbackSignal()) {
        const created: ServicePrice = {
          id: `local-${crypto.randomUUID()}`,
          serviceKey: null,
          name: dto.name.trim(),
          category: dto.category,
          description: dto.description.trim(),
          priceUsd: this.normalizePrice(dto.priceUsd),
          isSeparateFromConventional: dto.isSeparateFromConventional,
          isActive: dto.isActive,
          isSystem: false,
          sortOrder: this.servicesSignal().length + 1,
          updatedAt: new Date().toISOString(),
        };
        const next = [...this.servicesSignal(), created];
        this.servicesSignal.set(next);
        this.saveLocalFallback(next);
        return created;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.errorMessageSignal.set(
          'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
        );
        return null;
      }

      const created = await this.repository.createServicePrice({
        ...dto,
        priceUsd: this.normalizePrice(dto.priceUsd),
      });
      const next = [...this.servicesSignal(), created];
      this.servicesSignal.set(next);
      this.saveLocalFallback(next);
      return created;
    } catch (error) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(error, 'No se pudo crear la sesión o servicio.'),
      );
      return null;
    } finally {
      this.removeSavingId('__creating__');
    }
  }

  async deleteServicePrice(id: string): Promise<boolean> {
    this.addSavingId(id);
    this.errorMessageSignal.set(null);

    try {
      if (!this.usingLocalFallbackSignal()) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          this.errorMessageSignal.set(
            'Sin conexión a internet. Verifica tu conexión e intenta nuevamente.',
          );
          return false;
        }
        await this.repository.deleteServicePrice(id);
      }
      const next = this.servicesSignal().filter((svc) => svc.id !== id);
      this.servicesSignal.set(next);
      this.saveLocalFallback(next);
      return true;
    } catch (error) {
      this.errorMessageSignal.set(
        toFriendlyNetworkError(error, 'No se pudo eliminar el servicio.'),
      );
      return false;
    } finally {
      this.removeSavingId(id);
    }
  }

  private addSavingId(id: string): void {
    this.savingIdsSignal.update((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  private removeSavingId(id: string): void {
    this.savingIdsSignal.update((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  private normalizePrice(value: number): number {
    if (!Number.isFinite(value) || value < 0) return 0;
    return Number(value.toFixed(2));
  }

  private cloneDefaults(): ServicePrice[] {
    return DEFAULT_SERVICE_PRICES.map((item) => ({ ...item }));
  }

  private loadLocalFallback(): ServicePrice[] {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (!raw) return this.cloneDefaults();
      const parsed = JSON.parse(raw) as ServicePrice[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : this.cloneDefaults();
    } catch {
      return this.cloneDefaults();
    }
  }

  private saveLocalFallback(items: ServicePrice[]): void {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }
}
