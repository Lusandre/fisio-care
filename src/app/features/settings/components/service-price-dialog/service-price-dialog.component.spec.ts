import { DIALOG_DATA } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrnDialogRef } from '@spartan-ng/brain/dialog';
import { describe, it, expect, vi } from 'vitest';
import { ServicePrice } from '../../../../models/service-price.models';
import { ClinicStateService } from '../../../../services/clinic-state.service';
import { ServicePriceService } from '../../../../services/service-price.service';
import {
  ServicePriceDialogComponent,
  ServicePriceDialogContext,
} from './service-price-dialog.component';

const EXISTING_SERVICE: ServicePrice = {
  id: 'svc-1',
  serviceKey: 'ondas-choque',
  name: 'Ondas de Choque',
  category: 'adicional',
  description: 'Tratamiento',
  priceUsd: 80,
  isSeparateFromConventional: true,
  isSystem: true,
  isActive: true,
  sortOrder: 2,
  updatedAt: '2026-06-01',
};

describe('ServicePriceDialogComponent', () => {
  let fixture: ComponentFixture<ServicePriceDialogComponent>;
  let component: ServicePriceDialogComponent;
  let createServicePriceMock: ReturnType<typeof vi.fn>;
  let saveServicePriceMock: ReturnType<typeof vi.fn>;
  let servicesSig: ReturnType<typeof signal<ServicePrice[]>>;
  let dialogRefMock: {
    dialogId: number;
    close: ReturnType<typeof vi.fn>;
    registerDescription: ReturnType<typeof vi.fn>;
    unregisterDescription: ReturnType<typeof vi.fn>;
    state: ReturnType<typeof signal<'open' | 'closed'>>;
  };

  function setup(ctx?: ServicePriceDialogContext): void {
    createServicePriceMock = vi.fn();
    saveServicePriceMock = vi.fn().mockResolvedValue(true);
    servicesSig = signal<ServicePrice[]>([EXISTING_SERVICE]);
    dialogRefMock = {
      dialogId: 1,
      close: vi.fn(),
      registerDescription: vi.fn(),
      unregisterDescription: vi.fn(),
      state: signal<'open' | 'closed'>('open'),
    };

    TestBed.configureTestingModule({
      imports: [ServicePriceDialogComponent],
      providers: [
        { provide: DIALOG_DATA, useValue: ctx },
        { provide: BrnDialogRef, useValue: dialogRefMock },
        {
          provide: ClinicStateService,
          useValue: { bcvRate: signal(50) },
        },
        {
          provide: ServicePriceService,
          useValue: {
            services: servicesSig,
            errorMessage: signal<string | null>(null),
            createServicePrice: createServicePriceMock,
            saveServicePrice: saveServicePriceMock,
          },
        },
      ],
    });

    fixture = TestBed.createComponent(ServicePriceDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should compute equivalentBs and create a new service price', async () => {
    setup(undefined);
    const created: ServicePrice = { ...EXISTING_SERVICE, id: 'svc-new', name: 'Masaje', priceUsd: 40 };
    createServicePriceMock.mockResolvedValue(created);

    const internal = component as unknown as {
      isEditing: boolean;
      equivalentBs: () => number;
      form: { patchValue: (v: Record<string, unknown>) => void };
      onCategoryChange: (cat: 'sesion' | 'adicional') => void;
      submit: () => Promise<void>;
    };

    expect(internal.isEditing).toBe(false);
    expect(internal.equivalentBs()).toBe(1500);

    internal.form.patchValue({ name: 'Masaje', priceUsd: 40 });
    internal.onCategoryChange('adicional');
    expect(internal.equivalentBs()).toBe(2000);

    await internal.submit();
    expect(createServicePriceMock).toHaveBeenCalledTimes(1);
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: created });
  });

  it('should edit existing service price and close dialog', async () => {
    setup({ service: EXISTING_SERVICE });
    const internal = component as unknown as {
      isEditing: boolean;
      equivalentBs: () => number;
      submit: () => Promise<void>;
    };

    expect(internal.isEditing).toBe(true);
    expect(internal.equivalentBs()).toBe(4000);

    await internal.submit();
    expect(saveServicePriceMock).toHaveBeenCalledWith(
      'svc-1',
      expect.objectContaining({ name: 'Ondas de Choque', priceUsd: 80 }),
    );
    expect(dialogRefMock.close).toHaveBeenCalledWith({ saved: EXISTING_SERVICE });
  });
});
