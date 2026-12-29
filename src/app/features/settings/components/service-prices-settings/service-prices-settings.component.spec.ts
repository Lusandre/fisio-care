import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { Subject } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ServicePrice } from '../../../../models/service-price.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { ServicePriceService } from '../../../../services/service-price.service';
import { ServicePricesSettingsComponent } from './service-prices-settings.component';

const MOCK_SERVICES: ServicePrice[] = [
  {
    id: 'svc-1',
    serviceKey: 'sesiones-fisioterapia',
    name: 'Sesión de Fisioterapia',
    category: 'sesion',
    description: 'Convencional',
    priceUsd: 30,
    isSeparateFromConventional: false,
    isSystem: true,
    isActive: true,
    sortOrder: 1,
    updatedAt: '2026-06-01',
  },
  {
    id: 'svc-2',
    serviceKey: null,
    name: 'Láser de Alta Potencia',
    category: 'adicional',
    description: 'Extra',
    priceUsd: 25,
    isSeparateFromConventional: true,
    isSystem: false,
    isActive: true,
    sortOrder: 2,
    updatedAt: '2026-06-01',
  },
];

describe('ServicePricesSettingsComponent', () => {
  let fixture: ComponentFixture<ServicePricesSettingsComponent>;
  let component: ServicePricesSettingsComponent;
  let saveServicePriceMock: ReturnType<typeof vi.fn>;
  let deleteServicePriceMock: ReturnType<typeof vi.fn>;
  let dialogOpenMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    saveServicePriceMock = vi.fn().mockResolvedValue(true);
    deleteServicePriceMock = vi.fn().mockResolvedValue(true);
    dialogOpenMock = vi.fn().mockReturnValue({ closed$: new Subject().asObservable() });

    await TestBed.configureTestingModule({
      imports: [ServicePricesSettingsComponent],
      providers: [
        {
          provide: ClinicStateService,
          useValue: { bcvRate: signal(50) },
        },
        {
          provide: ServicePriceService,
          useValue: {
            services: signal<ServicePrice[]>(MOCK_SERVICES),
            sessionServices: signal<ServicePrice[]>(MOCK_SERVICES.filter((s) => s.category === 'sesion')),
            extraServices: signal<ServicePrice[]>(MOCK_SERVICES.filter((s) => s.category === 'adicional')),
            loading: signal(false),
            usingLocalFallback: signal(false),
            savingId: signal<string | null>(null),
            errorMessage: signal<string | null>(null),
            reload: vi.fn().mockResolvedValue(undefined),
            saveServicePrice: saveServicePriceMock,
            deleteServicePrice: deleteServicePriceMock,
          },
        },
        {
          provide: HlmDialogService,
          useValue: { open: dialogOpenMock },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ServicePricesSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and filter services by category', () => {
    const internal = component as unknown as {
      filteredServices: () => ServicePrice[];
      setFilter: (f: 'all' | 'sesion' | 'adicional') => void;
    };

    expect(component).toBeTruthy();
    expect(internal.filteredServices()).toHaveLength(2);

    internal.setFilter('adicional');
    expect(internal.filteredServices().map((s) => s.id)).toEqual(['svc-2']);
  });

  it('should validate and save inline price drafts', async () => {
    const internal = component as unknown as {
      onPriceInput: (s: ServicePrice, v: string) => void;
      isPriceDirty: (s: ServicePrice) => boolean;
      saveInlinePrice: (s: ServicePrice) => Promise<void>;
      priceErrors: () => Record<string, string>;
      feedbackMessage: () => string | null;
    };

    internal.onPriceInput(MOCK_SERVICES[0], '-5');
    expect(internal.isPriceDirty(MOCK_SERVICES[0])).toBe(true);
    await internal.saveInlinePrice(MOCK_SERVICES[0]);
    expect(internal.priceErrors()['svc-1']).toContain('precio válido');
    expect(saveServicePriceMock).not.toHaveBeenCalled();

    internal.onPriceInput(MOCK_SERVICES[0], '35.5');
    await internal.saveInlinePrice(MOCK_SERVICES[0]);
    expect(saveServicePriceMock).toHaveBeenCalledWith(
      'svc-1',
      expect.objectContaining({ priceUsd: 35.5 }),
    );
    expect(internal.isPriceDirty(MOCK_SERVICES[0])).toBe(false);
    expect(internal.feedbackMessage()).toContain('$35.50');
  });

  it('should toggle active status and confirm delete', async () => {
    const internal = component as unknown as {
      toggleActive: (s: ServicePrice, active: boolean) => Promise<void>;
      requestDelete: (id: string) => void;
      confirmDeleteId: () => string | null;
      confirmDelete: (s: ServicePrice) => Promise<void>;
    };

    await internal.toggleActive(MOCK_SERVICES[1], false);
    expect(saveServicePriceMock).toHaveBeenCalledWith(
      'svc-2',
      expect.objectContaining({ isActive: false }),
    );

    internal.requestDelete('svc-2');
    expect(internal.confirmDeleteId()).toBe('svc-2');
    await internal.confirmDelete(MOCK_SERVICES[1]);
    expect(deleteServicePriceMock).toHaveBeenCalledWith('svc-2');
    expect(internal.confirmDeleteId()).toBeNull();
  });
});
