import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../core/auth/auth.service';
import { ErrorNotificationService } from '../core/errors/error-notification.service';
import {
  CLINICAL_CATALOG_REPOSITORY,
  ClinicalCatalogRepository,
} from '../core/repositories/clinical-catalog.repository';
import {
  ClinicalCatalogItem,
  ClinicalCatalogService,
  normalizeCatalogLabel,
} from './clinical-catalog.service';

describe('ClinicalCatalogService', () => {
  let service: ClinicalCatalogService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let roleSignal: ReturnType<typeof signal<StaffRole>>;
  let notifySpy: ReturnType<typeof vi.fn>;
  let repoMock: {
    loadAll: ReturnType<typeof vi.fn>;
    seedDefaults: ReturnType<typeof vi.fn>;
    createItem: ReturnType<typeof vi.fn>;
    updateItem: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<{ id: string } | null>(null);
    roleSignal = signal<StaffRole>('fisioterapeuta');
    notifySpy = vi.fn();
    repoMock = {
      loadAll: vi.fn().mockResolvedValue([]),
      seedDefaults: vi.fn().mockResolvedValue([]),
      createItem: vi.fn(),
      updateItem: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ClinicalCatalogService,
        {
          provide: CLINICAL_CATALOG_REPOSITORY,
          useValue: repoMock as unknown as ClinicalCatalogRepository,
        },
        {
          provide: AuthService,
          useValue: {
            user: userSignal,
            role: roleSignal,
          },
        },
        {
          provide: ErrorNotificationService,
          useValue: {
            notify: notifySpy,
          },
        },
      ],
    });

    service = TestBed.inject(ClinicalCatalogService);
  });

  it('normalizes catalog labels by stripping accents, casing, and extra whitespace', () => {
    expect(normalizeCatalogLabel('  Édema   Crónico  ')).toBe('edema cronico');
    expect(normalizeCatalogLabel('LASÈGUE')).toBe('lasegue');
  });

  it('populates initial seed catalog across all 9 categories and computes active counts', () => {
    const counts = service.activeCountByCategory();
    expect(service.categories.length).toBe(9);
    expect(counts.antecedente).toBeGreaterThan(10);
    expect(counts.farmacologico).toBeGreaterThan(10);
    expect(counts.agravante).toBeGreaterThan(10);
    expect(service.antecedenteFrequent().length).toBeGreaterThan(0);
    expect(service.antecedenteCatalog().length).toBeGreaterThanOrEqual(
      service.antecedenteFrequent().length,
    );
  });

  it('adds items, rejects empty or duplicate labels (active and inactive), and supports reactivation', () => {
    expect(service.addItem('agravante', '   ')).toEqual({ ok: false, reason: 'empty' });

    const added = service.addItem('agravante', '  Saltar   cuerda ', true);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.item.label).toBe('Saltar cuerda');
    expect(service.aggravatingFrequent()).toContain('Saltar cuerda');

    // Duplicate active (accent/case insensitive)
    const dupActive = service.addItem('agravante', 'saltar cuerda');
    expect(dupActive.ok).toBe(false);
    if (!dupActive.ok) {
      expect(dupActive.reason).toBe('duplicate_active');
    }

    // Deactivate -> duplicate_inactive
    service.toggleActive(added.item.id);
    expect(service.aggravatingCatalog()).not.toContain('Saltar cuerda');
    const dupInactive = service.addItem('agravante', 'SALTAR CUERDA');
    expect(dupInactive.ok).toBe(false);
    if (!dupInactive.ok) {
      expect(dupInactive.reason).toBe('duplicate_inactive');
    }

    // Reactivate with isFrequent = false
    service.reactivateItem(added.item.id, false);
    expect(service.aggravatingCatalog()).toContain('Saltar cuerda');
    expect(service.aggravatingFrequent()).not.toContain('Saltar cuerda');
  });

  it('toggles frequent flag and renames items while preventing duplicate renames', () => {
    const first = service.items().find((i) => i.category === 'mitigante')!;
    const second = service.items().find((i) => i.category === 'mitigante' && i.id !== first.id)!;

    const prevFreq = first.isFrequent;
    service.toggleFrequent(first.id);
    expect(service.items().find((i) => i.id === first.id)?.isFrequent).toBe(!prevFreq);

    expect(service.updateLabel(first.id, '   ').ok).toBe(false);
    expect(service.updateLabel('non-existent', 'Nuevo').ok).toBe(false);
    expect(service.updateLabel(first.id, second.label).ok).toBe(false);

    const renamed = service.updateLabel(first.id, '  Baño  de contraste ');
    expect(renamed.ok).toBe(true);
    expect(service.items().find((i) => i.id === first.id)?.label).toBe('Baño de contraste');
  });

  it('loads remote catalog from repository and seeds defaults when empty for admin', async () => {
    const remoteItem: ClinicalCatalogItem = {
      id: 'remote-1',
      category: 'palpacion',
      label: 'Nódulo miofascial',
      isFrequent: true,
      isActive: true,
    };
    repoMock.loadAll.mockResolvedValueOnce([remoteItem]);
    await service.refreshFromRepository();
    expect(service.items()).toEqual([remoteItem]);

    // Empty remote + admin -> calls seedDefaults
    roleSignal.set('admin');
    repoMock.loadAll.mockResolvedValueOnce([]);
    repoMock.seedDefaults.mockResolvedValueOnce([remoteItem]);
    await service.refreshFromRepository();
    expect(repoMock.seedDefaults).toHaveBeenCalledTimes(1);
    expect(service.items()).toEqual([remoteItem]);
  });

  it('rolls back optimistic update and notifies when remote createItem rejects', async () => {
    userSignal.set({ id: 'user-1' });
    const countBefore = service.items().length;
    repoMock.createItem.mockRejectedValue(new Error('Network failure'));

    const res = service.addItem('neurologico', 'Signo de Hoffman (+)');
    expect(res.ok).toBe(true);

    // Wait for rejected promise microtask to settle
    await Promise.resolve();
    await Promise.resolve();

    expect(service.items().length).toBe(countBefore);
    expect(notifySpy).toHaveBeenCalled();
  });

  it('reverts optimistic update and returns offline error when navigator.onLine is false', () => {
    userSignal.set({ id: 'user-1' });
    const countBefore = service.items().length;
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    try {
      const res = service.addItem('neurologico', 'Signo de Babinski');
      expect(res).toEqual({ ok: false, reason: 'offline' });
      expect(service.items().length).toBe(countBefore);
      expect(repoMock.createItem).not.toHaveBeenCalled();
      expect(notifySpy).toHaveBeenCalled();
    } finally {
      onLineSpy.mockRestore();
    }
  });
});
