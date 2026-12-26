import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Patient } from '../../../../models/clinic.models';
import {
  PatientListComponent,
  PatientListItem,
} from './patient-list.component';

const MOCK_ITEMS: PatientListItem[] = [
  {
    patient: {
      id: 'p1',
      fullName: 'María González',
      cedula: 'V-14.222.333',
      phone: '04141234567',
      activePackage: null,
      clinicalAssessment: {
        weightKg: 65,
        heightCm: 165,
        origin: 'Particular',
        medicalDiagnosis: '',
        mainSymptom: '',
        affectedZones: [],
        updatedAt: '2026-06-01',
      },
    },
    badge: { label: '+3 a favor', className: 'border-emerald-200' },
  },
];

describe('PatientListComponent', () => {
  let fixture: ComponentFixture<PatientListComponent>;
  let component: PatientListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PatientListComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PatientListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('items', MOCK_ITEMS);
    fixture.componentRef.setInput('counts', {
      all: 1,
      pending: 0,
      noHistory: 1,
      quickProfile: 0,
    });
    fixture.detectChanges();
  });

  it('should create and emit searchQueryChange on input', () => {
    const spy = vi.fn();
    component.searchQueryChange.subscribe(spy);

    const internal = component as unknown as { onSearchInput: (e: Event) => void };
    expect(component).toBeTruthy();

    internal.onSearchInput({ target: { value: 'maria' } } as unknown as Event);
    expect(spy).toHaveBeenCalledWith('maria');
  });

  it('should clear search and clear all filters', () => {
    const searchSpy = vi.fn();
    const filterSpy = vi.fn();
    component.searchQueryChange.subscribe(searchSpy);
    component.quickFilterChange.subscribe(filterSpy);

    const internal = component as unknown as {
      clearSearch: () => void;
      clearFilters: () => void;
    };

    internal.clearSearch();
    expect(searchSpy).toHaveBeenCalledWith('');

    internal.clearFilters();
    expect(searchSpy).toHaveBeenCalledTimes(2);
    expect(filterSpy).toHaveBeenCalledWith('all');
  });

  it('should progressively render patients in batches of 40 and auto-expand to selectedPatientId', () => {
    const manyItems: PatientListItem[] = Array.from({ length: 55 }, (_, i) => ({
      patient: {
        id: `p-${i + 1}`,
        fullName: `Paciente ${i + 1}`,
        cedula: `V-${10000000 + i}`,
        phone: '+584140000000',
        activePackage: null,
        clinicalAssessment: {
          weightKg: 70,
          heightCm: 170,
          origin: 'Particular',
          medicalDiagnosis: '',
          mainSymptom: '',
          affectedZones: [],
          updatedAt: '2026-01-01',
        },
      },
      badge: null,
    }));

    fixture.componentRef.setInput('items', manyItems);
    fixture.componentRef.setInput('selectedPatientId', 'p-1');
    fixture.detectChanges();

    const internal = component as unknown as {
      visibleItems: () => PatientListItem[];
      remainingCount: () => number;
      showMore: () => void;
    };

    expect(internal.visibleItems()).toHaveLength(40);
    expect(internal.remainingCount()).toBe(15);

    fixture.componentRef.setInput('selectedPatientId', 'p-45');
    fixture.detectChanges();
    expect(internal.visibleItems()).toHaveLength(45);
    expect(internal.remainingCount()).toBe(10);

    internal.showMore();
    fixture.detectChanges();
    expect(internal.visibleItems()).toHaveLength(55);
    expect(internal.remainingCount()).toBe(0);
  });
});
