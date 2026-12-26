import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach } from 'vitest';
import { SessionEvolution } from '../../../../models/clinic.models';
import {
  EvolutionTimelineItem,
  PatientEvolutionTabComponent,
} from './patient-evolution-tab.component';

function buildItems(count: number): EvolutionTimelineItem[] {
  return Array.from({ length: count }, (_, idx) => {
    const evolution: SessionEvolution = {
      id: `ev-${idx + 1}`,
      patientId: 'p1',
      therapistId: 't1',
      date: `2026-06-${String(count - idx).padStart(2, '0')}`,
      painScale: idx === 0 ? 3 : 8,
      mobilityLevel: 'Funcional',
      mobilityNotes: '',
      clinicalNotes: `Nota ${idx + 1}`,
      homeRoutine: [],
    };
    return {
      evolution,
      therapistName: 'Lcda. Ana',
      sessionNumber: count - idx,
      formattedDate: `${String(count - idx).padStart(2, '0')}/06/2026`,
    };
  });
}

describe('PatientEvolutionTabComponent', () => {
  let fixture: ComponentFixture<PatientEvolutionTabComponent>;
  let component: PatientEvolutionTabComponent;

  beforeEach(async () => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PatientEvolutionTabComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientEvolutionTabComponent);
    component = fixture.componentInstance;
    const items = buildItems(7);
    fixture.componentRef.setInput(
      'evolutions',
      items.map((i) => i.evolution),
    );
    fixture.componentRef.setInput('timelineItems', items);
    fixture.detectChanges();
  });

  it('should create and paginate timeline items with pageSize 5', () => {
    const internal = component as unknown as {
      totalPages: () => number;
      safeCurrentPage: () => number;
      paginatedItems: () => EvolutionTimelineItem[];
      pageRangeLabel: () => string;
      nextPage: () => void;
      prevPage: () => void;
    };

    expect(component).toBeTruthy();
    expect(internal.totalPages()).toBe(2);
    expect(internal.safeCurrentPage()).toBe(1);
    expect(internal.paginatedItems()).toHaveLength(5);
    expect(internal.pageRangeLabel()).toBe('1–5 de 7');

    internal.nextPage();
    expect(internal.safeCurrentPage()).toBe(2);
    expect(internal.paginatedItems()).toHaveLength(2);
    expect(internal.pageRangeLabel()).toBe('6–7 de 7');

    internal.prevPage();
    expect(internal.safeCurrentPage()).toBe(1);
  });

  it('should compute latestEvolution and evaDelta', () => {
    const internal = component as unknown as {
      latestEvolution: () => SessionEvolution | null;
      evaDelta: () => number | null;
    };

    expect(internal.latestEvolution()?.id).toBe('ev-1');
    expect(internal.evaDelta()).toBe(-5);
  });

  it('should classify meaningful zones and generic clinical notes', () => {
    const internal = component as unknown as {
      isMeaningfulZone: (z?: string) => boolean;
      isGenericClinicalNote: (n?: string) => boolean;
    };

    expect(internal.isMeaningfulZone('Hombro Der.')).toBe(true);
    expect(internal.isMeaningfulZone('Zona tratada')).toBe(false);
    expect(internal.isMeaningfulZone('')).toBe(false);

    expect(internal.isGenericClinicalNote('Sesión completada en sala.')).toBe(true);
    expect(internal.isGenericClinicalNote('Dolor disminuyó al elevar hombro')).toBe(false);
  });
});
