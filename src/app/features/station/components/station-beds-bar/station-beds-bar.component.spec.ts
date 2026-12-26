import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Station } from '../../../../models/station.models';
import { TherapyTimerService } from '../../../../services/therapy-timer.service';
import { StationBedsBarComponent } from './station-beds-bar.component';

const MOCK_STATIONS: Station[] = [
  {
    id: 'camilla-1',
    name: 'Camilla 1',
    shortLabel: 'C1',
    status: 'Ocupada',
    patientId: 'p1',
    appointmentId: 'a1',
    therapistId: 't1',
    therapistName: 'Lcda. Ana',
    startedAtMs: 1_000_000,
  },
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
];

describe('StationBedsBarComponent', () => {
  let fixture: ComponentFixture<StationBedsBarComponent>;
  let component: StationBedsBarComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StationBedsBarComponent],
      providers: [
        {
          provide: TherapyTimerService,
          useValue: {
            getMostUrgentTimerForPatient: vi.fn().mockReturnValue(null),
            formatRemaining: vi.fn().mockReturnValue('05:00'),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StationBedsBarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('stations', MOCK_STATIONS);
    fixture.componentRef.setInput('patientNames', { p1: 'María González' });
    fixture.componentRef.setInput('nowMs', 1_000_000 + 45 * 60_000);
    fixture.detectChanges();
  });

  it('should create and extract patient first name cleanly', () => {
    expect(component).toBeTruthy();
    expect(component.getPatientFirstName('p1')).toBe('María');
    expect(component.getPatientFirstName('unknown')).toBe('Paciente');
    expect(component.getPatientFirstName(null)).toBe('');
  });

  it('should format elapsed time in minutes and hours', () => {
    expect(component.formatElapsed(1_000_000)).toBe('45m');
    expect(component.formatElapsed(null)).toBe('');

    fixture.componentRef.setInput('nowMs', 1_000_000 + 125 * 60_000);
    fixture.detectChanges();
    expect(component.formatElapsed(1_000_000)).toBe('2h 5m');
  });
});
