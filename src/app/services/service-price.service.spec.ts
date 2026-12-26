import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import {
  SERVICE_PRICE_REPOSITORY,
  ServicePriceRepository,
} from '../core/repositories/service-price.repository';
import {
  CreateServicePriceDto,
  DEFAULT_SERVICE_PRICES,
  ServicePrice,
  UpdateServicePriceDto,
} from '../models/service-price.models';
import { ServicePriceService } from './service-price.service';

class MockServicePriceRepository implements ServicePriceRepository {
  rows: ServicePrice[] = DEFAULT_SERVICE_PRICES.map((s) => ({ ...s }));
  shouldFailLoad = false;
  shouldFailSave = false;

  async loadServicePrices(): Promise<ServicePrice[]> {
    if (this.shouldFailLoad) throw new Error('DB unavailable');
    return this.rows.map((r) => ({ ...r }));
  }

  async createServicePrice(dto: CreateServicePriceDto): Promise<ServicePrice> {
    if (this.shouldFailSave) throw new Error('Insert failed');
    const created: ServicePrice = {
      id: `svc-${this.rows.length + 1}`,
      serviceKey: null,
      name: dto.name.trim(),
      category: dto.category,
      description: dto.description.trim(),
      priceUsd: Number(dto.priceUsd.toFixed(2)),
      isSeparateFromConventional: dto.isSeparateFromConventional,
      isSystem: false,
      isActive: dto.isActive,
      sortOrder: this.rows.length + 1,
      updatedAt: '2026-12-20T00:00:00.000Z',
    };
    this.rows = [...this.rows, created];
    return { ...created };
  }

  async updateServicePrice(id: string, dto: UpdateServicePriceDto): Promise<ServicePrice> {
    if (this.shouldFailSave) throw new Error('Update failed');
    const existing = this.rows.find((r) => r.id === id);
    if (!existing) throw new Error('Not found');
    const updated: ServicePrice = {
      ...existing,
      name: dto.name.trim(),
      category: dto.category,
      description: dto.description.trim(),
      priceUsd: Number(dto.priceUsd.toFixed(2)),
      isSeparateFromConventional: dto.isSeparateFromConventional,
      isActive: dto.isActive,
      updatedAt: '2026-12-20T00:00:00.000Z',
    };
    this.rows = this.rows.map((r) => (r.id === id ? updated : r));
    return { ...updated };
  }

  async deleteServicePrice(id: string): Promise<void> {
    if (this.shouldFailSave) throw new Error('Delete failed');
    this.rows = this.rows.filter((r) => r.id !== id);
  }
}

describe('ServicePriceService', () => {
  let service: ServicePriceService;
  let repo: MockServicePriceRepository;
  let isAuthenticatedSignal: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    localStorage.clear();
    repo = new MockServicePriceRepository();
    isAuthenticatedSignal = signal(false);

    TestBed.configureTestingModule({
      providers: [
        ServicePriceService,
        { provide: SERVICE_PRICE_REPOSITORY, useValue: repo },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: isAuthenticatedSignal,
          },
        },
      ],
    });

    service = TestBed.inject(ServicePriceService);
  });

  it('initializes with default service prices and computes category/active filters', () => {
    expect(service.services().length).toBe(DEFAULT_SERVICE_PRICES.length);
    expect(service.sessionServices().length).toBe(1);
    expect(service.extraServices().length).toBe(3);
    expect(service.activeExtraServices().length).toBe(3);
    expect(service.defaultSessionPriceUsd()).toBe(30);
    expect(service.getPriceByKey('ondas-choque')).toBe(80);
    expect(service.getPriceByKey('non-existent', 25)).toBe(25);
  });

  it('reloads from repository, creates, updates, and deletes services', async () => {
    await service.reload();
    expect(service.usingLocalFallback()).toBe(false);

    const created = await service.createServicePrice({
      name: '  Punción Seca  ',
      category: 'adicional',
      description: '  Aplicación terapéutica  ',
      priceUsd: 35.5,
      isSeparateFromConventional: true,
      isActive: true,
    });
    expect(created).not.toBeNull();
    expect(created?.name).toBe('Punción Seca');
    expect(service.extraServices().length).toBe(4);

    const updated = await service.saveServicePrice('sys-sesiones-fisioterapia', {
      name: 'Sesión de Fisioterapia',
      category: 'sesion',
      description: 'Sesión actualizada',
      priceUsd: 40,
      isSeparateFromConventional: false,
      isActive: true,
    });
    expect(updated).toBe(true);
    expect(service.defaultSessionPriceUsd()).toBe(40);

    const deleted = await service.deleteServicePrice(created!.id);
    expect(deleted).toBe(true);
    expect(service.extraServices().length).toBe(3);
  });

  it('falls back to defaults when repository returns empty array', async () => {
    repo.rows = [];
    await service.reload();

    expect(service.services().length).toBe(DEFAULT_SERVICE_PRICES.length);
    expect(service.usingLocalFallback()).toBe(false);
  });

  it('switches to local fallback mode when reload fails and supports local CRUD with price normalization', async () => {
    repo.shouldFailLoad = true;
    await service.reload();

    expect(service.usingLocalFallback()).toBe(true);

    const created = await service.createServicePrice({
      name: 'Vendaje Neuromuscular',
      category: 'adicional',
      description: 'Kinesiotape',
      priceUsd: -15, // negative price should normalize to 0
      isSeparateFromConventional: true,
      isActive: false,
    });

    expect(created).not.toBeNull();
    expect(created?.priceUsd).toBe(0);
    expect(service.activeExtraServices().some((s) => s.id === created?.id)).toBe(false);

    const saved = await service.saveServicePrice(created!.id, {
      name: 'Vendaje Actualizado',
      category: 'adicional',
      description: 'Kinesiotape pro',
      priceUsd: 12.349,
      isSeparateFromConventional: true,
      isActive: true,
    });
    expect(saved).toBe(true);
    expect(service.services().find((s) => s.id === created!.id)?.priceUsd).toBe(12.35);

    const deleted = await service.deleteServicePrice(created!.id);
    expect(deleted).toBe(true);
    expect(service.services().some((s) => s.id === created!.id)).toBe(false);
  });

  it('sets errorMessage and returns failure when repository mutations reject', async () => {
    const spyUpdate = vi.spyOn(repo, 'updateServicePrice');
    repo.shouldFailSave = true;

    const saveOk = await service.saveServicePrice('sys-ondas-choque', {
      name: 'Ondas de Choque',
      category: 'adicional',
      description: 'Desc',
      priceUsd: 90,
      isSeparateFromConventional: true,
      isActive: true,
    });
    expect(saveOk).toBe(false);
    expect(spyUpdate).toHaveBeenCalled();
    expect(service.errorMessage()).toBeTruthy();
    expect(service.savingId()).toBeNull();

    const created = await service.createServicePrice({
      name: 'Fallido',
      category: 'adicional',
      description: 'Desc',
      priceUsd: 20,
      isSeparateFromConventional: true,
      isActive: true,
    });
    expect(created).toBeNull();
    expect(service.errorMessage()).toBeTruthy();

    const deleted = await service.deleteServicePrice('sys-ondas-choque');
    expect(deleted).toBe(false);
    expect(service.errorMessage()).toBeTruthy();
  });
});
