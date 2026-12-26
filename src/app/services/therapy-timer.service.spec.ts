import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TherapyTimer, TherapyTimerService } from './therapy-timer.service';

describe('TherapyTimerService', () => {
  let service: TherapyTimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00.000Z'));
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [TherapyTimerService],
    });

    service = TestBed.inject(TherapyTimerService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('starts a timer, clamps duration between 1 and 180 minutes, and formats remaining time', () => {
    service.startTimer({
      patientId: 'pat-1',
      patientName: 'Carlos Pérez',
      stationLabel: 'C1',
      optionId: 'tens',
      therapyName: 'TENS',
      durationMinutes: 15,
    });

    const timer = service.getTimerForTherapy('pat-1', 'tens');
    expect(timer).not.toBeNull();
    expect(timer?.status).toBe('running');
    expect(timer?.durationMinutes).toBe(15);
    expect(service.formatRemaining(timer!)).toBe('15:00');
    expect(service.hasRunningTimersForPatient('pat-1')).toBe(true);

    // Clamp low (< 1 -> 1) and high (> 180 -> 180)
    service.startTimer({
      patientId: 'pat-2',
      patientName: 'Ana',
      stationLabel: 'C2',
      optionId: 'crio',
      therapyName: 'Crioterapia',
      durationMinutes: 0,
    });
    expect(service.getTimerForTherapy('pat-2', 'crio')?.durationMinutes).toBe(1);

    service.startTimer({
      patientId: 'pat-2',
      patientName: 'Ana',
      stationLabel: 'C2',
      optionId: 'magneto',
      therapyName: 'Magnetoterapia',
      durationMinutes: 500,
    });
    expect(service.getTimerForTherapy('pat-2', 'magneto')?.durationMinutes).toBe(180);
  });

  it('counts down over time, transitions expired timers to completed, and populates completedAlerts', () => {
    service.startTimer({
      patientId: 'pat-1',
      patientName: 'Carlos Pérez',
      stationLabel: 'C1',
      optionId: 'tens',
      therapyName: 'TENS',
      durationMinutes: 1,
    });

    vi.advanceTimersByTime(30_000);
    const midTimer = service.getTimerForTherapy('pat-1', 'tens')!;
    expect(service.formatRemaining(midTimer)).toBe('00:30');
    expect(service.completedAlerts().length).toBe(0);

    vi.advanceTimersByTime(30_000);
    const doneTimer = service.getTimerForTherapy('pat-1', 'tens')!;
    expect(doneTimer.status).toBe('completed');
    expect(doneTimer.notified).toBe(true);
    expect(service.formatRemaining(doneTimer)).toBe('00:00');
    expect(service.completedAlerts().length).toBe(1);
    expect(service.hasRunningTimersForPatient('pat-1')).toBe(false);

    service.dismissAlert(doneTimer.id);
    expect(service.completedAlerts().length).toBe(0);
  });

  it('returns the most urgent timer for a patient (completed before soonest running)', () => {
    expect(service.getMostUrgentTimerForPatient(null)).toBeNull();
    expect(service.getMostUrgentTimerForPatient('pat-1')).toBeNull();

    service.startTimer({
      patientId: 'pat-1',
      patientName: 'Carlos',
      stationLabel: 'C1',
      optionId: 'magneto',
      therapyName: 'Magnetoterapia',
      durationMinutes: 25,
    });
    service.startTimer({
      patientId: 'pat-1',
      patientName: 'Carlos',
      stationLabel: 'C1',
      optionId: 'ultrasonido',
      therapyName: 'Ultrasonido',
      durationMinutes: 5,
    });

    // Soonest running is ultrasonido (5 min)
    expect(service.getMostUrgentTimerForPatient('pat-1')?.optionId).toBe('ultrasonido');

    // Advance 5 minutes so ultrasonido completes
    vi.advanceTimersByTime(5 * 60_000);
    const urgent = service.getMostUrgentTimerForPatient('pat-1');
    expect(urgent?.optionId).toBe('ultrasonido');
    expect(urgent?.status).toBe('completed');

    // After dismissing completed alert, magneto becomes most urgent
    service.dismissAlert(urgent!.id);
    expect(service.getMostUrgentTimerForPatient('pat-1')?.optionId).toBe('magneto');
  });

  it('restores a timer and immediately marks it completed if already past endsAtMs', () => {
    const expiredTimer: TherapyTimer = {
      id: 'pat-1:tens',
      patientId: 'pat-1',
      patientName: 'Carlos',
      stationLabel: 'C1',
      optionId: 'tens',
      therapyName: 'TENS',
      durationMinutes: 10,
      endsAtMs: Date.now() - 5000,
      status: 'running',
      notified: false,
      dismissed: false,
    };

    service.restoreTimer(expiredTimer);
    const restored = service.getTimerForTherapy('pat-1', 'tens');
    expect(restored?.status).toBe('completed');
    expect(restored?.notified).toBe(true);
    expect(restored?.dismissed).toBe(false);
  });

  it('cancels a single timer and clears all timers for a patient', () => {
    service.startTimer({
      patientId: 'pat-1',
      patientName: 'Carlos',
      stationLabel: 'C1',
      optionId: 'tens',
      therapyName: 'TENS',
      durationMinutes: 10,
    });
    service.startTimer({
      patientId: 'pat-1',
      patientName: 'Carlos',
      stationLabel: 'C1',
      optionId: 'ems',
      therapyName: 'EMS',
      durationMinutes: 15,
    });
    service.startTimer({
      patientId: 'pat-2',
      patientName: 'Ana',
      stationLabel: 'C2',
      optionId: 'tens',
      therapyName: 'TENS',
      durationMinutes: 10,
    });

    service.cancelTimer('pat-1', 'tens');
    expect(service.getTimerForTherapy('pat-1', 'tens')).toBeNull();
    expect(service.getTimerForTherapy('pat-1', 'ems')).not.toBeNull();

    service.clearPatientTimers('pat-1');
    expect(service.timers().filter((t) => t.patientId === 'pat-1').length).toBe(0);
    expect(service.timers().filter((t) => t.patientId === 'pat-2').length).toBe(1);
  });
});
