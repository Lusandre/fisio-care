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
});
