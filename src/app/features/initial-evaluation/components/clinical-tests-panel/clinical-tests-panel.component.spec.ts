import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CLINICAL_TEST_REGIONS,
  ClinicalTestDefinition,
  ClinicalTestResult,
} from '../../../../models/clinical-tests.models';
import { ClinicalTestCatalogService } from '../../../../services/clinical-test-catalog.service';
import { ClinicalTestsPanelComponent } from './clinical-tests-panel.component';

const MOCK_DEFINITIONS: ClinicalTestDefinition[] = [
  {
    id: 'd1',
    testKey: 'neer',
    region: 'hombro',
    category: 'Pinzamiento',
    label: 'Neer',
    kind: 'binary',
    supportsLaterality: true,
    config: {},
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'd2',
    testKey: 'slump',
    region: 'lumbar',
    category: 'Neurodinámica',
    label: 'Slump',
    kind: 'binary',
    supportsLaterality: false,
    config: {},
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'd3',
    testKey: 'daniels_hombro',
    region: 'hombro',
    category: 'Fuerza',
    label: 'Fuerza Abducción',
    kind: 'scale',
    supportsLaterality: true,
    config: { options: ['3', '4', '5'], unit: '/5' },
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'd4',
    testKey: 'longitud_mm_ii',
    region: 'cadera',
    category: 'Antropometría',
    label: 'Longitud MMII',
    kind: 'bilateral',
    supportsLaterality: false,
    config: { unit: 'cm' },
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 'd5',
    testKey: 'schober',
    region: 'lumbar',
    category: 'Movilidad',
    label: 'Test de Schober',
    kind: 'metric',
    supportsLaterality: false,
    config: { unit: 'cm' },
    sortOrder: 5,
    isActive: true,
  },
];

describe('ClinicalTestsPanelComponent', () => {
  let fixture: ComponentFixture<ClinicalTestsPanelComponent>;
  let component: ClinicalTestsPanelComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClinicalTestsPanelComponent],
      providers: [
        {
          provide: ClinicalTestCatalogService,
          useValue: {
            regions: CLINICAL_TEST_REGIONS,
            getDefinitionsByRegion: vi.fn((region: string) =>
              MOCK_DEFINITIONS.filter((d) => d.region === region),
            ),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ClinicalTestsPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('results', []);
    fixture.componentRef.setInput('suggestedRegion', 'hombro');
    fixture.detectChanges();
  });

  it('should create and group definitions for the active region', () => {
    const internal = component as unknown as {
      activeRegion: () => string;
      groupedDefinitions: () => { category: string; items: ClinicalTestDefinition[] }[];
    };
    expect(component).toBeTruthy();
    expect(internal.activeRegion()).toBe('hombro');
    expect(internal.groupedDefinitions().length).toBe(2);
  });

  it('should toggle bilateral binary test and emit updated results', () => {
    const spy = vi.fn();
    component.resultsChange.subscribe(spy);

    const internal = component as unknown as {
      toggleBinarySide: (
        def: ClinicalTestDefinition,
        side: 'left' | 'right',
        value: 'Positivo (+)' | 'Negativo (-)',
      ) => void;
    };

    internal.toggleBinarySide(MOCK_DEFINITIONS[0], 'right', 'Positivo (+)');
    expect(spy).toHaveBeenCalledTimes(1);
    const emitted = spy.mock.calls[0][0] as ClinicalTestResult[];
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({
      testKey: 'neer',
      kind: 'binary',
      rightValue: 'Positivo (+)',
      laterality: 'Derecha',
    });
  });

  it('should update bilateral measurement and compute delta', () => {
    const spy = vi.fn();
    component.resultsChange.subscribe(spy);

    const internal = component as unknown as {
      updateBilateral: (def: ClinicalTestDefinition, side: 'left' | 'right', val: string) => void;
      getBilateralDelta: (testKey: string) => string | null;
    };

    internal.updateBilateral(MOCK_DEFINITIONS[3], 'left', '85.5');
    expect(spy).toHaveBeenCalledWith([
      expect.objectContaining({ testKey: 'longitud_mm_ii', leftValue: 85.5, rightValue: null }),
    ]);

    fixture.componentRef.setInput('results', [
      {
        testKey: 'longitud_mm_ii',
        label: 'Longitud MMII',
        region: 'cadera',
        category: 'Antropometría',
        kind: 'bilateral',
        leftValue: 85.5,
        rightValue: 87,
        unit: 'cm',
      },
    ]);
    fixture.detectChanges();

    expect(internal.getBilateralDelta('longitud_mm_ii')).toBe('1.5');
  });

  it('should clear only active region results on clearActiveRegion', () => {
    const existing: ClinicalTestResult[] = [
      {
        testKey: 'neer',
        label: 'Neer',
        region: 'hombro',
        category: 'Pinzamiento',
        kind: 'binary',
        rightValue: 'Positivo (+)',
      },
      {
        testKey: 'slump',
        label: 'Slump',
        region: 'lumbar',
        category: 'Neurodinámica',
        kind: 'binary',
        value: 'Negativo (-)',
      },
    ];
    fixture.componentRef.setInput('results', existing);
    fixture.detectChanges();

    const spy = vi.fn();
    component.resultsChange.subscribe(spy);

    const internal = component as unknown as {
      requestClearActiveRegion: () => void;
      confirmClearRegion: () => boolean;
      clearActiveRegion: () => void;
    };

    internal.requestClearActiveRegion();
    expect(internal.confirmClearRegion()).toBe(true);

    internal.clearActiveRegion();
    expect(internal.confirmClearRegion()).toBe(false);
    expect(spy).toHaveBeenCalledWith([existing[1]]);
  });
});
