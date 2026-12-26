import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Station, WaitingRoomPatient } from '../../../../models/station.models';
import { StationWaitingListComponent } from './station-waiting-list.component';

const FREE_STATIONS: Station[] = [
  {
    id: 'camilla-2',
    name: 'Camilla 2',
    shortLabel: 'C2',
    status: 'Libre',
    patientId: null,
    appointmentId: null,
    therapistId: null,
    therapistName: null,
    startedAtMs: null,
  },
  {
    id: 'camilla-3',
    name: 'Camilla 3',
    shortLabel: 'C3',
    status: 'Libre',
    patientId: null,
    appointmentId: null,
    therapistId: null,
    therapistName: null,
    startedAtMs: null,
  },
];

const WAITING_PATIENTS: WaitingRoomPatient[] = [
  {
    id: 'p1',
    appointmentId: 'a1',
    fullName: 'Carlos Pérez',
    phone: '04141234567',
    shortDiagnosis: 'Lumbalgia',
    affectedZone: 'Lumbar',
    assignedTherapist: 'Lcda. Ana',
    packageInfo: null,
    queueStatus: 'En espera',
  },
];

describe('StationWaitingListComponent', () => {
  let fixture: ComponentFixture<StationWaitingListComponent>;
  let component: StationWaitingListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StationWaitingListComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(StationWaitingListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('waitingPatients', WAITING_PATIENTS);
    fixture.componentRef.setInput('freeStations', FREE_STATIONS);
    fixture.componentRef.setInput('therapistOptions', [{ id: 't1', fullName: 'Lcda. Ana' }]);
    fixture.detectChanges();
  });

  it('should resolve defaultFreeStationId and respect preferredBedId', () => {
    expect(component).toBeTruthy();
    expect(component.defaultFreeStationId()).toBe('camilla-2');

    fixture.componentRef.setInput('preferredBedId', 'camilla-3');
    fixture.detectChanges();
    expect(component.defaultFreeStationId()).toBe('camilla-3');
  });

  it('should allow per-appointment bed override and emit assignPatient', () => {
    const assignSpy = vi.fn();
    component.assignPatient.subscribe(assignSpy);

    component.onBedChange('a1', 'camilla-3');
    expect(component.getSelectedBed('a1')).toBe('camilla-3');

    component.onAssign('a1');
    expect(assignSpy).toHaveBeenCalledWith({ appointmentId: 'a1', stationId: 'camilla-3' });
  });

  it('should format therapist/station labels and emit therapistFilterChange', () => {
    const filterSpy = vi.fn();
    component.therapistFilterChange.subscribe(filterSpy);

    expect(component.therapistItemToString('all')).toBe('Todos los fisios');
    expect(component.therapistItemToString('t1')).toBe('Lcda. Ana');
    expect(component.stationItemToString('camilla-2')).toBe('C2');

    component.onTherapistChange('t1');
    expect(filterSpy).toHaveBeenCalledWith('t1');
  });
});
