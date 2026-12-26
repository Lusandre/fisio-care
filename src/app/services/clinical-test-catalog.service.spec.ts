import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService, StaffRole } from '../core/auth/auth.service';
import {
  CLINICAL_TEST_DEFINITION_REPOSITORY,
  ClinicalTestDefinitionRepository,
} from '../core/repositories/clinical-test-definition.repository';
import { ClinicalTestDefinition } from '../models/clinical-tests.models';
import { ClinicalTestCatalogService } from './clinical-test-catalog.service';

describe('ClinicalTestCatalogService', () => {
  let service: ClinicalTestCatalogService;
  let userSignal: ReturnType<typeof signal<{ id: string } | null>>;
  let roleSignal: ReturnType<typeof signal<StaffRole>>;
  let repoMock: {
    loadAll: ReturnType<typeof vi.fn>;
    seedDefaults: ReturnType<typeof vi.fn>;
    createDefinition: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    userSignal = signal<{ id: string } | null>(null);
    roleSignal = signal<StaffRole>('fisioterapeuta');
    repoMock = {
      loadAll: vi.fn().mockResolvedValue([]),
      seedDefaults: vi.fn().mockResolvedValue([]),
      createDefinition: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        ClinicalTestCatalogService,
        {
          provide: CLINICAL_TEST_DEFINITION_REPOSITORY,
          useValue: repoMock as unknown as ClinicalTestDefinitionRepository,
        },
        {
          provide: AuthService,
          useValue: {
            user: userSignal,
            role: roleSignal,
          },
        },
      ],
    });

    service = TestBed.inject(ClinicalTestCatalogService);
  });

  it('provides default clinical test definitions and filters active definitions by region', () => {
    expect(service.definitions().length).toBeGreaterThan(0);
    expect(service.activeDefinitions().length).toBe(service.definitions().length);

    const shoulderDefs = service.getDefinitionsByRegion('hombro');
    expect(shoulderDefs.length).toBeGreaterThan(0);
    expect(shoulderDefs.every((d) => d.region === 'hombro' && d.isActive)).toBe(true);
  });

  it('detects anatomical region from affected zones and medical diagnosis', () => {
    expect(service.detectRegionFromZones(['Hombro Der.'])).toBe('hombro');
    expect(service.detectRegionFromZones([], 'Desgarro de manguito rotador')).toBe('hombro');
    expect(service.detectRegionFromZones(['Rodilla Izq.'])).toBe('rodilla');
    expect(service.detectRegionFromZones([], 'Post-op LCA')).toBe('rodilla');
    expect(service.detectRegionFromZones(['Lumbar'])).toBe('lumbar');
    expect(service.detectRegionFromZones([], 'Ciática derecha')).toBe('lumbar');
    expect(service.detectRegionFromZones(['Cuello'])).toBe('cervical');
    expect(service.detectRegionFromZones(['Cadera Der.'])).toBe('cadera');
    expect(service.detectRegionFromZones([], 'Tendinitis de Aquiles')).toBe('tobillo');
    expect(service.detectRegionFromZones(['Muñeca Der.'])).toBe('codo_muneca');
    expect(service.detectRegionFromZones([], 'Epicondilitis lateral')).toBe('codo_muneca');
    expect(service.detectRegionFromZones([], 'Hemiparesia post-ACV')).toBe('neuro');
    // Default fallback
    expect(service.detectRegionFromZones(['Zona desconocida'])).toBe('hombro');
  });

  it('replaces definitions when remote repository returns data', async () => {
    const customDef: ClinicalTestDefinition = {
      id: 'def-remote-1',
      testKey: 'custom_neer',
      region: 'hombro',
      category: 'Impingement',
      label: 'Neer Custom',
      kind: 'binary',
      supportsLaterality: true,
      config: {},
      sortOrder: 1,
      isActive: true,
    };
    repoMock.loadAll.mockResolvedValueOnce([customDef]);

    await service.refreshFromRepository();

    expect(service.definitions()).toEqual([customDef]);
    expect(repoMock.seedDefaults).not.toHaveBeenCalled();
  });

  it('seeds default definitions when remote repository is empty and user is admin', async () => {
    roleSignal.set('admin');
    repoMock.loadAll.mockResolvedValueOnce([]);
    const seededDef: ClinicalTestDefinition = {
      id: 'seeded-1',
      testKey: 'lachman',
      region: 'rodilla',
      category: 'Estabilidad',
      label: 'Lachman',
      kind: 'binary',
      supportsLaterality: true,
      config: {},
      sortOrder: 1,
      isActive: true,
    };
    repoMock.seedDefaults.mockResolvedValueOnce([seededDef]);

    await service.refreshFromRepository();

    expect(repoMock.seedDefaults).toHaveBeenCalledTimes(1);
    expect(service.definitions()).toEqual([seededDef]);
  });

  it('does not seed defaults for non-admin when remote repository is empty', async () => {
    roleSignal.set('fisioterapeuta');
    repoMock.loadAll.mockResolvedValueOnce([]);

    await service.refreshFromRepository();

    expect(repoMock.seedDefaults).not.toHaveBeenCalled();
  });
});
