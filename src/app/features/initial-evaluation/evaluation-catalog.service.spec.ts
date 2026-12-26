import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService, StaffRole } from '../../core/auth/auth.service';
import { CLINICAL_CATALOG_REPOSITORY } from '../../core/repositories/clinical-catalog.repository';
import { EvaluationCatalogService } from './evaluation-catalog.service';

describe('EvaluationCatalogService', () => {
  let service: EvaluationCatalogService;

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        EvaluationCatalogService,
        {
          provide: AuthService,
          useValue: {
            user: signal(null),
            role: signal<StaffRole>('fisioterapeuta'),
          },
        },
        {
          provide: CLINICAL_CATALOG_REPOSITORY,
          useValue: null,
        },
      ],
    });

    service = TestBed.inject(EvaluationCatalogService);
  });

  it('initializes with default diagnoses, AMA movements, and special tests', () => {
    expect(service.diagnoses().length).toBeGreaterThan(0);
    expect(service.amaMovements()).toContain('Flexión Hombro');
    expect(service.specialTests()).toContain('Impingement Neer');
  });

  it('appends unique diagnoses, AMA movements, and special tests case-insensitively and ignores blanks', () => {
    const initialDiagCount = service.diagnoses().length;
    service.addDiagnosis('   ');
    expect(service.diagnoses().length).toBe(initialDiagCount);

    service.addDiagnosis('  Tendinopatía rotuliana  ');
    expect(service.diagnoses()).toContain('Tendinopatía rotuliana');
    service.addDiagnosis('tendinopatía rotuliana');
    expect(service.diagnoses().length).toBe(initialDiagCount + 1);

    const initialAmaCount = service.amaMovements().length;
    service.addAmaMovement('Pronación Antebrazo');
    service.addAmaMovement('pronación antebrazo');
    expect(service.amaMovements().length).toBe(initialAmaCount + 1);

    const initialTestsCount = service.specialTests().length;
    service.addSpecialTest('Test de Yocum');
    service.addSpecialTest('TEST DE YOCUM');
    expect(service.specialTests().length).toBe(initialTestsCount + 1);
  });

  it('computes zone presets for single and combined anatomical regions', () => {
    expect(service.getPresetsForZones([])).toBeNull();
    expect(service.getPresetsForZones(['Antebrazo'])).toBeNull();

    const shoulder = service.getPresetsForZones(['Hombro Der.']);
    expect(shoulder).not.toBeNull();
    expect(shoulder?.label).toBe('Hombro');
    expect(shoulder?.movements).toContain('Abducción Hombro');
    expect(shoulder?.tests).toContain('Hawkins-Kennedy');

    const combined = service.getPresetsForZones(['Lumbar', 'Rodilla Izq.', 'Tobillo Der.']);
    expect(combined).not.toBeNull();
    expect(combined?.label).toBe('Columna Lumbar + Rodilla + Tobillo');
    expect(combined?.movements).toContain('Flexión Lumbar');
    expect(combined?.movements).toContain('Flexión Rodilla');
    expect(combined?.movements).toContain('Dorsiflexión Tobillo');
    expect(combined?.tests).toContain('Test de Lasègue');
    expect(combined?.tests).toContain('Test de Lachman');
    expect(combined?.tests).toContain('Test de Cajón Anterior (Tobillo)');
  });

  it('rehydrates persisted catalogs from localStorage on creation', () => {
    localStorage.setItem(
      'fisio_eval_catalogs_v1',
      JSON.stringify({
        diagnoses: ['Diagnóstico Guardado'],
        amaMovements: ['Movimiento Guardado'],
        specialTests: ['Test Guardado'],
      }),
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        EvaluationCatalogService,
        {
          provide: AuthService,
          useValue: {
            user: signal(null),
            role: signal<StaffRole>('fisioterapeuta'),
          },
        },
        {
          provide: CLINICAL_CATALOG_REPOSITORY,
          useValue: null,
        },
      ],
    });

    const rehydrated = TestBed.inject(EvaluationCatalogService);
    expect(rehydrated.diagnoses()).toEqual(['Diagnóstico Guardado']);
    expect(rehydrated.amaMovements()).toEqual(['Movimiento Guardado']);
    expect(rehydrated.specialTests()).toEqual(['Test Guardado']);
  });
});
