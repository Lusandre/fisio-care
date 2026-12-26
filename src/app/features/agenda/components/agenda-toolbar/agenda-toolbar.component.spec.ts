import { Signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppointmentStatus, Therapist } from '../../../../models/clinic.models';
import {
  AgendaStatusCounts,
  AgendaToolbarComponent,
} from './agenda-toolbar.component';

interface TestableAgendaToolbar {
  activePopoverFilterCount: Signal<number>;
  formattedTitle: Signal<string>;
  selectedTherapistColor: Signal<string | null>;
  statusSelectValue: Signal<string>;
  statusOptions: Signal<readonly { value: string; label: string; count: number }[]>;
  therapistItemToString: (id: string) => string;
  statusItemToString: (val: string) => string;
  onSearchInput(event: Event): void;
  clearSearch(): void;
  onSelectTherapist(value: string | string[] | null | undefined): void;
  onSelectStatus(value: string | string[] | null | undefined): void;
}

describe('AgendaToolbarComponent', () => {
  let fixture: ComponentFixture<AgendaToolbarComponent>;
  let component: TestableAgendaToolbar;

  const therapists: Therapist[] = [
    { id: 't-1', fullName: 'Lcda. Yudleydis León', specialty: 'Trauma', avatarInitials: 'YL' },
    { id: 't-2', fullName: 'Lic. Carlos Ruiz', specialty: 'Deportiva', avatarInitials: 'CR' },
  ];

  const counts: AgendaStatusCounts = {
    total: 10,
    pending: 3,
    confirmed: 2,
    inRoom: 1,
    completed: 2,
    noShow: 1,
    canceled: 1,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AgendaToolbarComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AgendaToolbarComponent);
    fixture.componentRef.setInput('title', 'diciembre 2026');
    fixture.componentRef.setInput('currentView', 'timeGridWeek');
    fixture.componentRef.setInput('selectedTherapistId', 'all');
    fixture.componentRef.setInput('therapists', therapists);
    fixture.componentRef.setInput('statusCounts', counts);
    fixture.detectChanges();

    component = fixture.componentInstance as unknown as TestableAgendaToolbar;
  });

  it('should create and capitalize formattedTitle', () => {
    expect(fixture.componentInstance).toBeTruthy();
    expect(component.formattedTitle()).toBe('Diciembre 2026');
  });

  it('should compute activePopoverFilterCount respecting readOnly mode', () => {
    expect(component.activePopoverFilterCount()).toBe(0);

    fixture.componentRef.setInput('selectedTherapistId', 't-1');
    fixture.componentRef.setInput('selectedStatusFilter', 'Confirmada');
    fixture.detectChanges();
    expect(component.activePopoverFilterCount()).toBe(2);

    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    expect(component.activePopoverFilterCount()).toBe(1);
  });

  it('should resolve therapist display names and color', () => {
    expect(component.selectedTherapistColor()).toBeNull();
    expect(component.therapistItemToString('all')).toBe('Todos los fisios');
    expect(component.therapistItemToString('t-1')).toBe('Lcda. Yudleydis León');

    fixture.componentRef.setInput('selectedTherapistId', 't-1');
    fixture.detectChanges();
    expect(component.selectedTherapistColor()).toBeTruthy();
  });

  it('should format status options and statusItemToString with counts', () => {
    expect(component.statusSelectValue()).toBe('all');
    expect(component.statusOptions().length).toBe(7);
    expect(component.statusItemToString('all')).toBe('Todos los estados (10)');
    expect(component.statusItemToString('Pendiente')).toBe('Pendiente (3)');

    fixture.componentRef.setInput('selectedStatusFilter', 'En sala');
    fixture.detectChanges();
    expect(component.statusSelectValue()).toBe('En sala');
  });

  it('should emit searchQueryChange on search input and clearSearch', () => {
    const spy = vi.fn();
    fixture.componentInstance.searchQueryChange.subscribe(spy);

    component.onSearchInput({ target: { value: 'María' } } as unknown as Event);
    expect(spy).toHaveBeenCalledWith('María');

    component.clearSearch();
    expect(spy).toHaveBeenCalledWith('');
  });

  it('should emit therapistChange and statusFilterChange correctly', () => {
    const therapistSpy = vi.fn();
    const statusSpy = vi.fn();
    fixture.componentInstance.therapistChange.subscribe(therapistSpy);
    fixture.componentInstance.statusFilterChange.subscribe(statusSpy);

    component.onSelectTherapist(['t-2']);
    expect(therapistSpy).toHaveBeenCalledWith('t-2');

    component.onSelectTherapist(null);
    expect(therapistSpy).toHaveBeenCalledWith('all');

    component.onSelectStatus('Confirmada' as AppointmentStatus);
    expect(statusSpy).toHaveBeenCalledWith('Confirmada');

    component.onSelectStatus('all');
    expect(statusSpy).toHaveBeenCalledWith(null);
  });
});
